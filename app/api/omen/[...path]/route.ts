import { handleGatewayRequest, type GatewayConfig } from '@/lib/gateway/handler'
import { cloudflareRestAdapter, DEFAULT_CLOUDFLARE_MODEL } from '@/lib/gateway/providers/cloudflare'
import { DEFAULT_GEMINI_FREE_MODELS, DEFAULT_GEMINI_MODEL, geminiAdapter } from '@/lib/gateway/providers/gemini'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function config(): GatewayConfig {
  const env = process.env
  const allowed = env.GEMINI_ALLOWED_MODELS?.split(',').map((s) => s.trim()).filter(Boolean) ?? DEFAULT_GEMINI_FREE_MODELS
  return {
    runtime: 'vercel',
    adapters: {
      cloudflare: cloudflareRestAdapter(env.CLOUDFLARE_ACCOUNT_ID, env.CLOUDFLARE_API_TOKEN, env.CLOUDFLARE_AI_MODEL || DEFAULT_CLOUDFLARE_MODEL),
      gemini: geminiAdapter(env.GEMINI_API_KEY, env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL, allowed),
    },
    allowedOrigins: env.OMEN_ALLOWED_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean) ?? [],
    turnstileSecret: env.TURNSTILE_SECRET_KEY || undefined,
    sessionSecret: env.OMEN_SESSION_SECRET || undefined,
    search: { provider: env.SEARCH_PROVIDER === 'tavily' ? 'tavily' : 'wikipedia', tavilyKey: env.TAVILY_API_KEY },
    enableTestRoutes: env.OMEN_ENABLE_TEST_ROUTES === 'true',
    rateLimitPerMinute: Number(env.OMEN_RATE_LIMIT_PER_MINUTE) || 20,
  }
}

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return handleGatewayRequest(request, config(), `/${path.join('/')}`)
}

export { handle as GET, handle as POST, handle as OPTIONS }
