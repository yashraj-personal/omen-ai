import { ProviderError, toProviderError } from './errors'
import type { ProviderAdapter } from './providers/types'
import type { ChatRequestBody, GatewayErrorCode, ProviderId, ProviderStatus, StreamEvent } from './types'

const PRIORITY: ProviderId[] = ['cloudflare', 'gemini']
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000
const OUTAGE_COOLDOWN_MS = 60 * 1000
const MAX_COOLDOWN_MS = 60 * 60 * 1000

export const ALL_UNAVAILABLE_MESSAGE =
  'Both AI providers have reached their free limits or are temporarily unavailable. Your chats are safe. Please try again later.'

/**
 * Per-isolate health memory. Cloudflare and Vercel may run several instances,
 * so this is a best-effort cooldown that avoids hammering an exhausted provider.
 */
interface Health {
  cooldownUntil: number | null
  lastError: ProviderStatus['lastError']
}
const health: Record<ProviderId, Health> = {
  cloudflare: { cooldownUntil: null, lastError: null },
  gemini: { cooldownUntil: null, lastError: null },
}
let lastProvider: ProviderId | null = null

export function getLastProvider() {
  return lastProvider
}

export function getHealth(id: ProviderId) {
  const entry = health[id]
  if (entry.cooldownUntil && entry.cooldownUntil < Date.now()) entry.cooldownUntil = null
  return entry
}

function recordFailure(id: ProviderId, error: ProviderError) {
  const entry = health[id]
  entry.lastError = { code: error.code, message: error.message, at: Date.now() }
  if (error.code === 'quota_exhausted' || error.code === 'rate_limited') {
    const ms = error.retryAfter ? Math.min(error.retryAfter * 1000, MAX_COOLDOWN_MS) : QUOTA_COOLDOWN_MS
    entry.cooldownUntil = Date.now() + ms
  } else if (error.code === 'unavailable') {
    entry.cooldownUntil = Date.now() + OUTAGE_COOLDOWN_MS
  }
}

function recordSuccess(id: ProviderId) {
  health[id].cooldownUntil = null
  lastProvider = id
}

/** Exposed for tests: force a provider into cooldown as if its quota ran out. */
export function simulateQuotaExhaustion(id: ProviderId, ms = QUOTA_COOLDOWN_MS) {
  recordFailure(id, new ProviderError('quota_exhausted', `Simulated: ${id} free quota exhausted.`, 429, ms / 1000))
}
export function resetHealth() {
  for (const id of PRIORITY) health[id] = { cooldownUntil: null, lastError: null }
  lastProvider = null
}

interface Candidate {
  adapter: ProviderAdapter
  model: string
}

function buildCandidates(adapters: Record<ProviderId, ProviderAdapter>, body: ChatRequestBody, needsImages: boolean) {
  const notes: string[] = []
  const mode = body.mode ?? 'auto'
  const order = mode === 'auto' ? PRIORITY : [mode]
  const candidates: Candidate[] = []

  for (const id of order) {
    const adapter = adapters[id]
    if (body.enabled?.[id] === false) {
      if (mode !== 'auto') notes.push(`${adapter.label} is disabled in Settings.`)
      continue
    }
    if (!adapter.configured) {
      notes.push(`${adapter.label} is not configured on the server.`)
      continue
    }
    if (needsImages && !adapter.supportsImages) {
      notes.push(`${adapter.label} cannot read images, so it was skipped for this message.`)
      continue
    }
    const cooldown = getHealth(id).cooldownUntil
    if (cooldown && mode === 'auto') {
      notes.push(`${adapter.label} is cooling down after hitting its limit.`)
      continue
    }
    candidates.push({ adapter, model: body.models?.[id]?.trim() || adapter.defaultModel })
  }
  return { candidates, notes }
}

/**
 * Pick a provider and pull its FIRST token before anything is sent to the
 * browser. Fallback happens only here, so a user never sees duplicated text.
 */
export async function orchestrate(
  adapters: Record<ProviderId, ProviderAdapter>,
  body: ChatRequestBody,
  system: string,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const encoder = new TextEncoder()
  const send = (controller: ReadableStreamDefaultController<Uint8Array>, event: StreamEvent) =>
    controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))

  const needsImages = body.messages.some((m) => m.images?.length)
  const { candidates, notes } = buildCandidates(adapters, body, needsImages)
  const temperature = Math.min(Math.max(body.temperature ?? 0.8, 0), 1.5)

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let firstFailed: ProviderId | undefined
      let lastError: ProviderError | null = null

      for (const { adapter, model } of candidates) {
        let iterator: AsyncIterator<string>
        let first: IteratorResult<string>
        try {
          const iterable = await adapter.run({ system, messages: body.messages, model, temperature, signal })
          iterator = iterable[Symbol.asyncIterator]()
          first = await iterator.next()
        } catch (raw) {
          if (signal.aborted) return controller.close()
          const error = toProviderError(adapter.label, raw)
          recordFailure(adapter.id, error)
          lastError = error
          if (error.shouldFallback && (body.mode ?? 'auto') === 'auto') {
            firstFailed ??= adapter.id
            continue
          }
          send(controller, { type: 'error', code: error.code, message: error.message, retryable: error.shouldFallback })
          return controller.close()
        }

        recordSuccess(adapter.id)
        send(controller, { type: 'meta', provider: adapter.id, model, fallbackFrom: firstFailed, notes })
        try {
          if (!first.done && first.value) send(controller, { type: 'delta', text: first.value })
          while (!first.done) {
            if (signal.aborted) break
            const next = await iterator.next()
            if (next.done) break
            if (next.value) send(controller, { type: 'delta', text: next.value })
          }
          send(controller, { type: 'done' })
        } catch (raw) {
          if (!signal.aborted) {
            const error = toProviderError(adapter.label, raw)
            recordFailure(adapter.id, error)
            const code: GatewayErrorCode = error.code === 'safety' ? 'safety' : 'stream_interrupted'
            send(controller, {
              type: 'error',
              code,
              message: code === 'safety' ? error.message : `The answer from ${adapter.label} was interrupted. You can retry.`,
              retryable: true,
            })
          }
        }
        return controller.close()
      }

      if (lastError && !lastError.shouldFallback) {
        send(controller, { type: 'error', code: lastError.code, message: lastError.message, retryable: false })
      } else if (candidates.length === 0 && notes.length && !lastError) {
        const anyConfigured = Object.values(adapters).some((a) => a.configured)
        send(controller, {
          type: 'error',
          code: anyConfigured ? 'all_unavailable' : 'missing_credentials',
          message: anyConfigured ? `${ALL_UNAVAILABLE_MESSAGE} (${notes.join(' ')})` : 'No AI provider is configured yet. Follow the setup guide to add Cloudflare Workers AI or a Gemini free-tier key.',
          retryable: anyConfigured,
        })
      } else {
        send(controller, { type: 'error', code: 'all_unavailable', message: ALL_UNAVAILABLE_MESSAGE, retryable: true })
      }
      controller.close()
    },
  })
}
