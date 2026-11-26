import { classifyHttpError, toProviderError } from '../errors'
import { readSseData } from '../sse'
import type { GatewayMessage } from '../types'
import type { ProviderAdapter, ProviderRunInput } from './types'

/** Minimal shape of the Workers AI binding (env.AI). */
export interface WorkersAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>
}

export const DEFAULT_CLOUDFLARE_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast'

function toCloudflareMessages(system: string, messages: GatewayMessage[]) {
  return [
    { role: 'system', content: system },
    ...messages.map((m) => ({
      role: m.role,
      content: m.images?.length ? `${m.content}\n\n[${m.images.length} image(s) were attached but this model cannot view images.]` : m.content,
    })),
  ]
}

async function* parseCloudflareStream(stream: ReadableStream<Uint8Array>) {
  for await (const data of readSseData(stream)) {
    if (data === '[DONE]') return
    try {
      const json = JSON.parse(data) as { response?: string; p?: string }
      if (json.response) yield json.response
    } catch {
      // Ignore keep-alive / malformed chunks.
    }
  }
}

function validateModel(model: string) {
  if (!/^@cf\/[\w.\-/]+$/.test(model) && !/^@hf\/[\w.\-/]+$/.test(model)) {
    throw toProviderError('Cloudflare', new Error('model not found: Cloudflare model IDs must start with @cf/ or @hf/'))
  }
}

/** Workers AI via the native binding (used inside the Cloudflare Worker). */
export function cloudflareBindingAdapter(binding: WorkersAiBinding | undefined, defaultModel: string): ProviderAdapter {
  return {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    configured: Boolean(binding),
    defaultModel,
    supportsImages: false,
    async run({ system, messages, model, temperature, signal }: ProviderRunInput) {
      validateModel(model)
      if (!binding) throw toProviderError('Cloudflare', new Error('AI binding is not configured'))
      try {
        const result = await binding.run(model, {
          messages: toCloudflareMessages(system, messages),
          stream: true,
          max_tokens: 2048,
          temperature,
        })
        if (signal?.aborted) throw new Error('aborted')
        if (result instanceof ReadableStream) return parseCloudflareStream(result as ReadableStream<Uint8Array>)
        const text = (result as { response?: string })?.response ?? ''
        return (async function* () {
          if (text) yield text
        })()
      } catch (error) {
        throw toProviderError('Cloudflare', error)
      }
    },
  }
}

/** Workers AI via its REST API (used by the optional Next.js gateway on Vercel). */
export function cloudflareRestAdapter(accountId: string | undefined, apiToken: string | undefined, defaultModel: string): ProviderAdapter {
  return {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    configured: Boolean(accountId && apiToken),
    defaultModel,
    supportsImages: false,
    async run({ system, messages, model, temperature, signal }: ProviderRunInput) {
      validateModel(model)
      let response: Response
      try {
        response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: toCloudflareMessages(system, messages), stream: true, max_tokens: 2048, temperature }),
          signal,
        })
      } catch (error) {
        throw toProviderError('Cloudflare', error)
      }
      if (!response.ok || !response.body) {
        const body = await response.text().catch(() => '')
        throw classifyHttpError('Cloudflare', response.status, body, response.headers.get('retry-after'))
      }
      return parseCloudflareStream(response.body)
    },
  }
}
