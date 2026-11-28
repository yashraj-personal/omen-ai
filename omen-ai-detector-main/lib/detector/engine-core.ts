/**
 * Detector runtime. Runs inside a dedicated Web Worker (see detector.worker.ts)
 * and, if workers are unavailable, on the main thread. Nothing here talks to a
 * server except the one-time model download from Hugging Face.
 */
import type { InferenceSession, Tensor } from 'onnxruntime-web'
import { scoreFromLogit, verdictFor } from './classify'
import { DETECTOR_LIMITS, DETECTRA_MODEL } from './config'
import { scanMetadata, sniffImageType } from './metadata'
import { loadModelBytes } from './model-store'
import { preprocessImage } from './preprocess'
import { type DetectionResult, type DetectorBackend, DetectorError, type DetectorStatus, INITIAL_STATUS } from './types'

type Ort = typeof import('onnxruntime-web')

export interface EngineOptions {
  /** Force a single backend (used by tests and `?detector=wasm`). */
  backend?: DetectorBackend
  onStatus: (status: DetectorStatus) => void
}

export function createEngine({ backend: forced, onStatus }: EngineOptions) {
  let status: DetectorStatus = { ...INITIAL_STATUS }
  let ready: Promise<{ ort: Ort; session: InferenceSession; backend: DetectorBackend }> | null = null
  let queue: Promise<unknown> = Promise.resolve()

  const emit = (patch: Partial<DetectorStatus>) => {
    status = { ...status, ...patch }
    onStatus(status)
  }

  async function webgpuAvailable() {
    try {
      const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu
      return Boolean(gpu && (await gpu.requestAdapter()))
    } catch {
      return false
    }
  }

  async function createSession(ort: Ort, bytes: ArrayBuffer, backend: DetectorBackend) {
    const session = await ort.InferenceSession.create(new Uint8Array(bytes), {
      executionProviders: [backend],
      graphOptimizationLevel: 'all',
    })
    // Warm-up on a neutral tensor proves the provider can actually execute the
    // graph (fp16 kernels fail on some GPUs only at run time).
    const size = DETECTRA_MODEL.inputSize
    const probe = new ort.Tensor('float32', new Float32Array(3 * size * size), [1, 3, size, size])
    const out = await session.run({ [session.inputNames[0]]: probe })
    const logit = Number((out[session.outputNames[0]] as Tensor).data[0])
    if (!Number.isFinite(logit)) {
      await session.release().catch(() => {})
      throw new Error('warm-up produced a non-finite output')
    }
    return session
  }

  async function boot() {
    const notes: string[] = []
    emit({ ...INITIAL_STATUS, phase: 'downloading', totalBytes: DETECTRA_MODEL.bytes })

    const [{ bytes, fromCache }, ort] = await Promise.all([
      loadModelBytes({
        onProgress: (loadedBytes, totalBytes) => emit({ phase: 'downloading', loadedBytes, totalBytes, progress: totalBytes ? loadedBytes / totalBytes : 0 }),
        onVerifying: () => emit({ phase: 'verifying' }),
      }),
      import('onnxruntime-web'),
    ])
    emit({ phase: 'initializing', fromCache, progress: 1, loadedBytes: DETECTRA_MODEL.bytes })

    ort.env.wasm.wasmPaths = `${self.location.origin}/ort/`
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
    ort.env.logLevel = 'error'

    const candidates: DetectorBackend[] = forced ? [forced] : (await webgpuAvailable()) ? ['webgpu', 'wasm'] : ['wasm']
    if (!forced && candidates[0] === 'wasm') notes.push('WebGPU unavailable — using WASM (CPU).')

    let lastError: unknown
    for (const backend of candidates) {
      try {
        const session = await createSession(ort, bytes, backend)
        emit({ phase: 'ready', backend, notes })
        return { ort, session, backend }
      } catch (error) {
        lastError = error
        if (backend === 'webgpu') notes.push(`WebGPU failed (${error instanceof Error ? error.message : 'unknown error'}) — fell back to WASM.`)
      }
    }
    throw new DetectorError('model', `The detector could not start on this device: ${lastError instanceof Error ? lastError.message : 'unknown error'}`)
  }

  function init() {
    if (!ready) {
      ready = boot().catch((error) => {
        ready = null
        const message = error instanceof Error ? error.message : 'The detector failed to load.'
        emit({ phase: 'error', error: message })
        throw error instanceof DetectorError ? error : new DetectorError('model', message)
      })
    }
    return ready
  }

  async function decode(blob: Blob) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image', colorSpaceConversion: 'none' })
        return { source: bitmap as CanvasImageSource, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
      } catch {
        if (typeof document === 'undefined') throw new DetectorError('decode', 'This image could not be decoded. It may be corrupt or too large for this device.')
      }
    }
    // Main-thread fallback: <img> applies EXIF orientation when drawn (CSS image-orientation: from-image).
    const url = URL.createObjectURL(blob)
    try {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      await img.decode()
      return { source: img as CanvasImageSource, width: img.naturalWidth, height: img.naturalHeight, close: () => {} }
    } catch {
      throw new DetectorError('decode', 'This image could not be decoded. It may be corrupt or too large for this device.')
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  async function analyzeNow(file: Blob, name: string): Promise<DetectionResult> {
    const started = performance.now()
    if (file.size > DETECTOR_LIMITS.maxBytes) {
      throw new DetectorError('too_large', `This image is ${(file.size / 1024 / 1024).toFixed(1)} MB. The detector accepts images up to ${DETECTOR_LIMITS.maxBytes / 1024 / 1024} MB.`)
    }
    const u8 = new Uint8Array(await file.arrayBuffer())
    const type = sniffImageType(u8)
    if (!type) throw new DetectorError('unsupported', 'Unsupported image format. AI DETECTOR accepts JPG, PNG and WEBP files.')

    const { session, ort, backend } = await init()
    const image = await decode(new Blob([u8], { type }))
    let input: Float32Array
    try {
      if (Math.min(image.width, image.height) < DETECTOR_LIMITS.minSide) {
        throw new DetectorError('too_small', `This image is only ${image.width}×${image.height}px. Use an image at least ${DETECTOR_LIMITS.minSide}px on each side.`)
      }
      if (Math.max(image.width, image.height) / Math.min(image.width, image.height) > DETECTOR_LIMITS.maxAspectRatio) {
        throw new DetectorError('unsupported', 'This image is too narrow or too wide to analyze reliably.')
      }
      input = preprocessImage(image.source, image.width, image.height)
    } finally {
      image.close()
    }

    const size = DETECTRA_MODEL.inputSize
    const tensor = new ort.Tensor('float32', input, [1, 3, size, size])
    const inferStart = performance.now()
    let logit: number
    try {
      const out = await session.run({ [session.inputNames[0]]: tensor })
      logit = Number((out[session.outputNames[0]] as Tensor).data[0])
    } catch (error) {
      throw new DetectorError('inference', `Inference failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    }
    const inferenceMs = performance.now() - inferStart
    const { raw, score } = scoreFromLogit(logit)

    return {
      verdict: verdictFor(score),
      score,
      rawScore: raw,
      logit,
      modelId: DETECTRA_MODEL.id,
      backend,
      durationMs: performance.now() - started,
      inferenceMs,
      image: { name, type, bytes: file.size, width: image.width, height: image.height },
      signals: scanMetadata(u8),
      analyzedAt: Date.now(),
    }
  }

  /** Analyses run one at a time so a single session is never used concurrently. */
  function analyze(file: Blob, name: string) {
    const job = queue.then(() => analyzeNow(file, name))
    queue = job.catch(() => {})
    return job
  }

  return { init: () => init().then(() => undefined), analyze, getStatus: () => status }
}

export type DetectorEngine = ReturnType<typeof createEngine>
