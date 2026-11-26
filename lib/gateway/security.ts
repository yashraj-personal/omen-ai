/** Sliding-window, per-isolate rate limiter keyed by client IP. */
const buckets = new Map<string, number[]>()

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs)
  if (hits.length >= limit) {
    buckets.set(key, hits)
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) }
  }
  hits.push(now)
  buckets.set(key, hits)
  if (buckets.size > 5000) buckets.clear()
  return { ok: true, retryAfter: 0 }
}

const encoder = new TextEncoder()

function toBase64Url(bytes: ArrayBuffer) {
  let binary = ''
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toBase64Url(await crypto.subtle.sign('HMAC', key, encoder.encode(data)))
}

/** Short-lived session token issued after a successful Turnstile check. */
export async function issueSessionToken(secret: string, ttlSeconds = 60 * 60) {
  const payload = `${Date.now() + ttlSeconds * 1000}.${crypto.randomUUID()}`
  return `${payload}.${await hmac(secret, payload)}`
}

export async function verifySessionToken(secret: string, token: string | null) {
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [expires, nonce, signature] = parts
  if (Number(expires) < Date.now()) return false
  const expected = await hmac(secret, `${expires}.${nonce}`)
  if (expected.length !== signature.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i)
  return diff === 0
}

export async function verifyTurnstile(secret: string, token: string, ip?: string | null) {
  const form = new FormData()
  form.append('secret', secret)
  form.append('response', token)
  if (ip) form.append('remoteip', ip)
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })
  const json = (await res.json().catch(() => ({}))) as { success?: boolean }
  return json.success === true
}
