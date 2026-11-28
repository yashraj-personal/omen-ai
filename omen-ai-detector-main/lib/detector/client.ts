'use client'

/**
 * Main-thread facade. Lazily spawns the detector worker the first time the
 * user opens AI DETECTOR; if module workers are unavailable it runs the same
 * engine on the main thread. Status is exposed for useSyncExternalStore.
 */
import { useSyncExternalStore } from 'react'
import type { DetectorEngine } from './engine-core'
import { type DetectionResult, type DetectorBackend, DetectorError, type DetectorErrorCode, type DetectorStatus, INITIAL_STATUS } from './types'

type Pending = { resolve: (value: DetectionResult | undefined) => void; reject: (error: unknown) => void }

let status: DetectorStatus = INITIAL_STATUS
const listeners = new Set<() => void>()
let worker: Worker | null = null
let fallback: DetectorEngine | null = null
let seq = 0
const pending = new Map<number, Pending>()

function setStatus(next: DetectorStatus) {
  status = next
  listeners.forEach((l) => l())
}

/** `?detector=wasm` or `?detector=webgpu` pins a backend (diagnostics/testing). */
function forcedBackend(): DetectorBackend | undefined {
  if (typeof window === 'undefined') return undefined
  const value = new URLSearchParams(window.location.search).get('detector')
  return value === 'wasm' || value === 'webgpu' ? value : undefined
}

function spawnWorker() {
  if (worker || mainThread) return
  try {
    worker = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module', name: 'omen-detector' })
    worker.onmessage = (event) => {
      const msg = event.data
      if (msg.type === 'status') return setStatus(msg.status)
      const job = pending.get(msg.id)
      if (!job) return
      pending.delete(msg.id)
      if (msg.type === 'done') job.resolve(msg.result)
      else job.reject(new DetectorError(msg.code as DetectorErrorCode, msg.message))
    }
    worker.onerror = (event) => {
      event.preventDefault()
      useMainThread(`Background worker failed (${event.message || 'unknown error'}).`)
    }
  } catch {
    useMainThread('Background workers unavailable.')
  }
}

let mainThread: Promise<DetectorEngine> | null = null

function useMainThread(reason: string) {
  worker?.terminate()
  worker = null
  mainThread ??= import('./engine-core').then(({ createEngine }) => {
    fallback = createEngine({ backend: forcedBackend(), onStatus: setStatus })
    const jobs = [...pending.values()]
    pending.clear()
    setStatus({ ...INITIAL_STATUS, phase: 'error', error: `${reason} Retry to run on the main thread.`, notes: [`${reason} Running on the main thread.`] })
    jobs.forEach((job) => job.reject(new DetectorError('model', `${reason} Please retry.`)))
    return fallback
  })
}

function post(message: { type: 'init' } | { type: 'analyze'; file: Blob; name: string }) {
  return new Promise<DetectionResult | undefined>((resolve, reject) => {
    const id = ++seq
    pending.set(id, { resolve, reject })
    worker!.postMessage({ ...message, id, backend: forcedBackend() })
  })
}

export const detector = {
  /** Starts the lazy download/initialization. Safe to call repeatedly. */
  prepare() {
    if (status.phase === 'ready' || (status.phase !== 'idle' && status.phase !== 'error')) return Promise.resolve()
    spawnWorker()
    const run = mainThread ? mainThread.then((engine) => engine.init()) : post({ type: 'init' }).then(() => undefined)
    return run.catch(() => {})
  },
  async analyze(file: File): Promise<DetectionResult> {
    spawnWorker()
    if (mainThread) return (await mainThread).analyze(file, file.name)
    const result = await post({ type: 'analyze', file, name: file.name })
    if (!result) throw new DetectorError('inference', 'The detector returned no result.')
    return result
  },
  getStatus: () => status,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export function useDetectorStatus() {
  return useSyncExternalStore(detector.subscribe, detector.getStatus, () => INITIAL_STATUS)
}
