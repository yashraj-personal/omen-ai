import { DETECTRA_MODEL, MODEL_CACHE_NAME } from './config'
import { DetectorError } from './types'

export async function sha256Hex(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function openCache() {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(MODEL_CACHE_NAME)
  } catch {
    return null
  }
}

interface LoadCallbacks {
  onProgress: (loaded: number, total: number) => void
  onVerifying: () => void
}

/**
 * Returns verified model bytes. Cache API hit → verify → reuse; otherwise one
 * download from the pinned Hugging Face revision with progress, then verify
 * and store. A corrupt cache entry is discarded and re-downloaded.
 */
export async function loadModelBytes({ onProgress, onVerifying }: LoadCallbacks): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
  const cache = await openCache()
  const cached = await cache?.match(DETECTRA_MODEL.url).catch(() => undefined)
  if (cached) {
    onVerifying()
    const bytes = await cached.arrayBuffer()
    if ((await sha256Hex(bytes)) === DETECTRA_MODEL.sha256) return { bytes, fromCache: true }
    await cache?.delete(DETECTRA_MODEL.url)
  }

  let response: Response
  try {
    response = await fetch(DETECTRA_MODEL.url, { credentials: 'omit', cache: 'no-store' })
  } catch {
    throw new DetectorError('model', 'Could not reach Hugging Face to download the detector model. Check your connection and retry.')
  }
  if (!response.ok || !response.body) throw new DetectorError('model', `Model download failed (HTTP ${response.status}).`)

  const total = Number(response.headers.get('content-length')) || DETECTRA_MODEL.bytes
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0
  onProgress(0, total)
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      loaded += value.byteLength
      onProgress(loaded, total)
    }
  } catch {
    throw new DetectorError('model', 'The model download was interrupted. Retry to continue.')
  }

  const merged = new Uint8Array(loaded)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  const bytes = merged.buffer

  onVerifying()
  const digest = await sha256Hex(bytes)
  if (digest !== DETECTRA_MODEL.sha256) {
    throw new DetectorError('model', `Model checksum mismatch (got ${digest.slice(0, 12)}…). The file was not used.`)
  }
  await cache?.put(DETECTRA_MODEL.url, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {})
  return { bytes, fromCache: false }
}

export async function isModelCached() {
  const cache = await openCache()
  return Boolean(await cache?.match(DETECTRA_MODEL.url).catch(() => undefined))
}

export async function clearModelCache() {
  if (typeof caches !== 'undefined') await caches.delete(MODEL_CACHE_NAME).catch(() => false)
}
