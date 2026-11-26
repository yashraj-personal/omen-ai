import type { GatewayStatus, StreamEvent } from '@/lib/gateway/types'

/** Point this at your Cloudflare Worker in production; defaults to the built-in Vercel gateway. */
export const GATEWAY_URL = (process.env.NEXT_PUBLIC_OMEN_GATEWAY_URL || '/api/omen').replace(/\/$/, '')

let sessionToken: string | null = null
export function setSessionToken(token: string | null) {
  sessionToken = token
}

function headers(): HeadersInit {
  return sessionToken ? { 'Content-Type': 'application/json', 'X-Omen-Session': sessionToken } : { 'Content-Type': 'application/json' }
}

export class GatewayHttpError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function fetchStatus(): Promise<GatewayStatus> {
  const res = await fetch(`${GATEWAY_URL}/status`, { cache: 'no-store' })
  if (!res.ok) throw new GatewayHttpError(res.status, 'Gateway unreachable')
  return res.json()
}

export async function createSession(turnstileToken: string) {
  const res = await fetch(`${GATEWAY_URL}/session`, { method: 'POST', headers: headers(), body: JSON.stringify({ token: turnstileToken }) })
  const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string }
  if (!res.ok) throw new GatewayHttpError(res.status, data.error ?? 'Verification failed')
  setSessionToken(data.token ?? null)
  return data.token ?? null
}

export async function search(query: string, lang: string) {
  const res = await fetch(`${GATEWAY_URL}/search`, { method: 'POST', headers: headers(), body: JSON.stringify({ query, lang }) })
  const data = (await res.json().catch(() => ({}))) as { results?: { title: string; url: string; snippet: string }[]; error?: string; provider?: string }
  if (!res.ok) throw new GatewayHttpError(res.status, data.error ?? 'Search failed')
  return { results: data.results ?? [], provider: data.provider ?? 'unknown' }
}

export async function* streamChat(body: unknown, signal: AbortSignal): AsyncGenerator<StreamEvent> {
  const res = await fetch(`${GATEWAY_URL}/chat`, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal })
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string }
    throw new GatewayHttpError(res.status, data.error ?? `Gateway error (HTTP ${res.status})`, data.code)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let nl: number
    while ((nl = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (line) yield JSON.parse(line) as StreamEvent
    }
  }
  if (buffer.trim()) yield JSON.parse(buffer) as StreamEvent
}
