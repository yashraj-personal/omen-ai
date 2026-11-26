export type ProviderId = 'cloudflare' | 'gemini'
export type ProviderMode = 'auto' | ProviderId

export type ChatRole = 'system' | 'user' | 'assistant'

export interface ImagePart {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
  /** Base64 without the data: prefix */
  data: string
}

export interface GatewayMessage {
  role: ChatRole
  content: string
  images?: ImagePart[]
}

export interface ChatRequestBody {
  messages: GatewayMessage[]
  system?: string
  mode?: ProviderMode
  enabled?: Partial<Record<ProviderId, boolean>>
  models?: Partial<Record<ProviderId, string>>
  temperature?: number
}

/** Streamed to the browser as newline-delimited JSON. */
export type StreamEvent =
  | { type: 'meta'; provider: ProviderId; model: string; fallbackFrom?: ProviderId; notes?: string[] }
  | { type: 'delta'; text: string }
  | { type: 'error'; code: GatewayErrorCode; message: string; retryable: boolean }
  | { type: 'done' }

export type GatewayErrorCode =
  | 'quota_exhausted'
  | 'all_unavailable'
  | 'unavailable'
  | 'invalid_credentials'
  | 'missing_credentials'
  | 'invalid_model'
  | 'invalid_request'
  | 'unsupported_input'
  | 'safety'
  | 'stream_interrupted'
  | 'rate_limited'
  | 'unauthorized'

export interface ProviderStatus {
  id: ProviderId
  configured: boolean
  model: string
  supportsImages: boolean
  cooldownUntil: number | null
  lastError: { code: GatewayErrorCode; message: string; at: number } | null
}

export interface GatewayStatus {
  runtime: 'cloudflare-worker' | 'vercel'
  providers: ProviderStatus[]
  turnstileRequired: boolean
  search: { provider: string; configured: boolean }
  lastProvider: ProviderId | null
}
