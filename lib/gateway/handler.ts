import { getHealth, getLastProvider, orchestrate, resetHealth, simulateQuotaExhaustion } from './orchestrator'
import { buildSystemPrompt } from './persona'
import type { ProviderAdapter } from './providers/types'
import { runSearch, type SearchConfig } from './search'
import { issueSessionToken, rateLimit, verifySessionToken, verifyTurnstile } from './security'
import type { ChatRequestBody, GatewayStatus, ProviderId } from './types'

export interface GatewayConfig {
  runtime: GatewayStatus['runtime']
  adapters: Record<ProviderId, ProviderAdapter>
  /** Comma-separated list of allowed browser origins. Empty = same-origin only. */
  allowedOrigins: string[]
  turnstileSecret?: string
  sessionSecret?: string
  search: SearchConfig
  /** Enables /test/* endpoints used to simulate quota exhaustion. Never enable in production. */
  enableTestRoutes?: boolean
  rateLimitPerMinute: number
}

const MAX_BODY_BYTES = 6 * 1024 * 1024
const MAX_MESSAGES = 60
const MAX_MESSAGE_CHARS = 60_000
const MAX_IMAGES = 4

function corsHeaders(request: Request, config: GatewayConfig): Record<string, string> {
  const origin = request.headers.get('Origin')
  if (!origin || !config.allowedOrigins.length) return {}
  const allowed = config.allowedOrigins.includes('*') || config.allowedOrigins.includes(origin)
  if (!allowed) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Omen-Session',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(data: unknown, status: number, extra: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  })
}

function clientIp(request: Request) {
  return request.headers.get('CF-Connecting-IP') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
}

function validateChat(body: unknown): { ok: true; value: ChatRequestBody & Record<string, unknown> } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Body must be a JSON object.' }
  const b = body as Record<string, unknown>
  if (!Array.isArray(b.messages) || b.messages.length === 0) return { ok: false, error: 'messages must be a non-empty array.' }
  if (b.messages.length > MAX_MESSAGES) return { ok: false, error: `Too many messages (max ${MAX_MESSAGES}).` }
  let images = 0
  for (const m of b.messages as Record<string, unknown>[]) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return { ok: false, error: 'Each message needs role "user" or "assistant".' }
    if (typeof m.content !== 'string' || m.content.length > MAX_MESSAGE_CHARS) return { ok: false, error: 'Message content is missing or too long.' }
    if (m.images !== undefined) {
      if (!Array.isArray(m.images)) return { ok: false, error: 'images must be an array.' }
      for (const img of m.images as Record<string, unknown>[]) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(String(img?.mimeType))) return { ok: false, error: 'Unsupported image type.' }
        if (typeof img.data !== 'string') return { ok: false, error: 'Invalid image data.' }
        images++
      }
    }
  }
  if (images > MAX_IMAGES) return { ok: false, error: `Too many images (max ${MAX_IMAGES}).` }
  if (b.mode !== undefined && !['auto', 'cloudflare', 'gemini'].includes(String(b.mode))) return { ok: false, error: 'Invalid provider mode.' }
  return { ok: true, value: b as unknown as ChatRequestBody & Record<string, unknown> }
}

async function requireSession(request: Request, config: GatewayConfig) {
  if (!config.turnstileSecret) return true
  return verifySessionToken(config.sessionSecret ?? config.turnstileSecret, request.headers.get('X-Omen-Session'))
}

export async function handleGatewayRequest(request: Request, config: GatewayConfig, path: string): Promise<Response> {
  const cors = corsHeaders(request, config)
  const origin = request.headers.get('Origin')
  if (origin && config.allowedOrigins.length && !cors['Access-Control-Allow-Origin']) {
    return json({ error: 'Origin not allowed.' }, 403, {})
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

  if (path === '/status' && request.method === 'GET') {
    const status: GatewayStatus = {
      runtime: config.runtime,
      providers: (['cloudflare', 'gemini'] as ProviderId[]).map((id) => {
        const adapter = config.adapters[id]
        const h = getHealth(id)
        return {
          id,
          configured: adapter.configured,
          model: adapter.defaultModel,
          supportsImages: adapter.supportsImages,
          cooldownUntil: h.cooldownUntil,
          lastError: h.lastError,
        }
      }),
      turnstileRequired: Boolean(config.turnstileSecret),
      search: { provider: config.search.provider === 'tavily' && config.search.tavilyKey ? 'tavily' : 'wikipedia', configured: true },
      lastProvider: getLastProvider(),
    }
    return json(status, 200, cors)
  }

  const limit = rateLimit(clientIp(request), config.rateLimitPerMinute, 60_000)
  if (!limit.ok) {
    return json({ error: `Slow down a little — try again in ${limit.retryAfter}s.`, code: 'rate_limited' }, 429, { ...cors, 'Retry-After': String(limit.retryAfter) })
  }

  if (path === '/session' && request.method === 'POST') {
    if (!config.turnstileSecret) return json({ token: null, required: false }, 200, cors)
    const { token } = ((await request.json().catch(() => ({}))) ?? {}) as { token?: string }
    if (!token) return json({ error: 'Missing Turnstile token.' }, 400, cors)
    const ok = await verifyTurnstile(config.turnstileSecret, token, clientIp(request))
    if (!ok) return json({ error: 'Human verification failed. Please retry.' }, 403, cors)
    return json({ token: await issueSessionToken(config.sessionSecret ?? config.turnstileSecret), required: true }, 200, cors)
  }

  if (config.enableTestRoutes && path.startsWith('/test/') && request.method === 'POST') {
    const [, , action, provider] = path.split('/')
    if (action === 'exhaust' && (provider === 'cloudflare' || provider === 'gemini')) {
      simulateQuotaExhaustion(provider)
      return json({ ok: true, exhausted: provider }, 200, cors)
    }
    if (action === 'reset') {
      resetHealth()
      return json({ ok: true }, 200, cors)
    }
  }

  if (!(await requireSession(request, config))) {
    return json({ error: 'Verification expired. Refresh verification and try again.', code: 'unauthorized' }, 401, cors)
  }

  if (path === '/search' && request.method === 'POST') {
    const { query, lang } = ((await request.json().catch(() => ({}))) ?? {}) as { query?: string; lang?: string }
    if (!query || typeof query !== 'string' || query.length > 300) return json({ error: 'Invalid search query.' }, 400, cors)
    try {
      return json(await runSearch(config.search, query, lang ?? 'en'), 200, cors)
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Search failed.', results: [] }, 502, cors)
    }
  }

  if (path === '/chat' && request.method === 'POST') {
    const length = Number(request.headers.get('Content-Length') ?? 0)
    if (length > MAX_BODY_BYTES) return json({ error: 'Request is too large (max 6 MB).' }, 413, cors)
    const text = await request.text()
    if (text.length > MAX_BODY_BYTES) return json({ error: 'Request is too large (max 6 MB).' }, 413, cors)
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400, cors)
    }
    const result = validateChat(parsed)
    if (!result.ok) return json({ error: result.error, code: 'invalid_request' }, 400, cors)
    const body = result.value
    const system = buildSystemPrompt({
      personality: typeof body.personality === 'string' ? body.personality : undefined,
      customInstructions: typeof body.customInstructions === 'string' ? body.customInstructions : undefined,
      memories: Array.isArray(body.memories) ? (body.memories as unknown[]).filter((m): m is string => typeof m === 'string') : undefined,
      languageHint: typeof body.languageHint === 'string' ? body.languageHint : undefined,
      userName: typeof body.userName === 'string' ? body.userName : undefined,
      searchContext: typeof body.searchContext === 'string' ? body.searchContext.slice(0, 6000) : undefined,
    })
    const stream = await orchestrate(config.adapters, body, system, request.signal)
    return new Response(stream, {
      headers: { ...cors, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
    })
  }

  return json({ error: 'Not found.' }, 404, cors)
}
