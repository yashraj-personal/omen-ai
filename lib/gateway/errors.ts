import type { GatewayErrorCode } from './types'

/** Codes that justify trying the next free provider. Everything else is surfaced to the user. */
const FALLBACK_CODES: GatewayErrorCode[] = ['quota_exhausted', 'unavailable', 'rate_limited']

export class ProviderError extends Error {
  code: GatewayErrorCode
  status: number
  /** Seconds the provider should be skipped for, when known. */
  retryAfter?: number

  constructor(code: GatewayErrorCode, message: string, status = 500, retryAfter?: number) {
    super(message)
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }

  get shouldFallback() {
    return FALLBACK_CODES.includes(this.code)
  }
}

/** Map an HTTP status + body text from a provider into a normalized ProviderError. */
export function classifyHttpError(provider: string, status: number, body: string, retryAfterHeader?: string | null) {
  const lower = body.toLowerCase()
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) || undefined : undefined

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('daily free allocation') || lower.includes('neurons')) {
    return new ProviderError('quota_exhausted', `${provider} free quota is exhausted or rate limited.`, 429, retryAfter)
  }
  if (status === 401 || status === 403 || lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('authentication error')) {
    return new ProviderError('invalid_credentials', `${provider} rejected the configured credentials. Check the API key / token.`, status)
  }
  if (status === 404 || lower.includes('no such model') || lower.includes('not found for api version') || lower.includes('is not supported for generatecontent')) {
    return new ProviderError('invalid_model', `${provider} could not find the configured model. Update the model ID in Settings.`, status)
  }
  if (lower.includes('safety') || lower.includes('blocked')) {
    return new ProviderError('safety', `${provider} declined this request for safety reasons.`, status)
  }
  if (status >= 500 || status === 408) {
    return new ProviderError('unavailable', `${provider} is temporarily unavailable (HTTP ${status}).`, status, retryAfter)
  }
  return new ProviderError('invalid_request', `${provider} rejected the request (HTTP ${status}).`, status)
}

export function toProviderError(provider: string, error: unknown): ProviderError {
  if (error instanceof ProviderError) return error
  const message = error instanceof Error ? error.message : String(error)
  const lower = message.toLowerCase()
  if (lower.includes('3036') || lower.includes('daily free allocation') || lower.includes('neurons') || lower.includes('capacity') || lower.includes('429')) {
    return new ProviderError('quota_exhausted', `${provider} free allocation is exhausted for now.`, 429)
  }
  if (lower.includes('no such model') || lower.includes('5007') || lower.includes('model not found')) {
    return new ProviderError('invalid_model', `${provider} could not find the configured model.`, 404)
  }
  if (lower.includes('5006') || lower.includes('input validation')) {
    return new ProviderError('invalid_request', `${provider} rejected the request input.`, 400)
  }
  return new ProviderError('unavailable', `${provider} network or service error: ${message.slice(0, 160)}`, 503)
}
