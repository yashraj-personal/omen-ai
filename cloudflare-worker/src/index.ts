import { handleGatewayRequest, type GatewayConfig } from '../../lib/gateway/handler'
import { cloudflareBindingAdapter, DEFAULT_CLOUDFLARE_MODEL, type WorkersAiBinding } from '../../lib/gateway/providers/cloudflare'
import { DEFAULT_GEMINI_FREE_MODELS, DEFAULT_GEMINI_MODEL, geminiAdapter } from '../../lib/gateway/providers/gemini'

export interface Env {
  AI: WorkersAiBinding
  CLOUDFLARE_AI_MODEL?: string
  GEMINI_API_KEY?: string
  GEMINI_MODEL?: string
  GEMINI_ALLOWED_MODELS?: string
  ALLOWED_ORIGINS?: string
  TURNSTILE_SECRET_KEY?: string
  OMEN_SESSION_SECRET?: string
  SEARCH_PROVIDER?: string
  TAVILY_API_KEY?: string
  ENABLE_TEST_ROUTES?: string
  RATE_LIMIT_PER_MINUTE?: string
}

function buildConfig(env: Env): GatewayConfig {
  const list = (value?: string) => value?.split(',').map((s) => s.trim()).filter(Boolean) ?? []
  const allowedGemini = list(env.GEMINI_ALLOWED_MODELS)
  return {
    runtime: 'cloudflare-worker',
    adapters: {
      cloudflare: cloudflareBindingAdapter(env.AI, env.CLOUDFLARE_AI_MODEL || DEFAULT_CLOUDFLARE_MODEL),
      gemini: geminiAdapter(env.GEMINI_API_KEY, env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL, allowedGemini.length ? allowedGemini : DEFAULT_GEMINI_FREE_MODELS),
    },
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    turnstileSecret: env.TURNSTILE_SECRET_KEY || undefined,
    sessionSecret: env.OMEN_SESSION_SECRET || undefined,
    search: { provider: env.SEARCH_PROVIDER === 'tavily' ? 'tavily' : 'wikipedia', tavilyKey: env.TAVILY_API_KEY },
    enableTestRoutes: env.ENABLE_TEST_ROUTES === 'true',
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE) || 20,
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/^\/api\/omen/, '').replace(/\/$/, '') || '/'
    return handleGatewayRequest(request, buildConfig(env), path)
  },
}
