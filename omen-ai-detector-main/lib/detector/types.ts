export type DetectionVerdict = 'ai' | 'real' | 'inconclusive'
export type DetectorBackend = 'webgpu' | 'wasm'

export interface MetadataSignal {
  id: string
  kind: 'ai' | 'real' | 'info'
  label: string
  detail: string
}

export interface DetectionResult {
  verdict: DetectionVerdict
  /** Calibrated AI likelihood score, 0–1. */
  score: number
  /** Uncalibrated sigmoid(logit), 0–1. */
  rawScore: number
  logit: number
  modelId: string
  backend: DetectorBackend
  /** Total wall time: decode + preprocess + inference. */
  durationMs: number
  inferenceMs: number
  image: { name: string; type: string; bytes: number; width: number; height: number }
  signals: MetadataSignal[]
  analyzedAt: number
}

export type DetectorPhase = 'idle' | 'downloading' | 'verifying' | 'initializing' | 'ready' | 'error'

export interface DetectorStatus {
  phase: DetectorPhase
  /** 0–1 for downloading. */
  progress: number
  loadedBytes: number
  totalBytes: number
  fromCache: boolean
  backend: DetectorBackend | null
  error: string | null
  notes: string[]
}

export type DetectorErrorCode = 'unsupported' | 'too_large' | 'too_small' | 'decode' | 'model' | 'inference'

export class DetectorError extends Error {
  constructor(
    public code: DetectorErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'DetectorError'
  }
}

export const INITIAL_STATUS: DetectorStatus = {
  phase: 'idle',
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  fromCache: false,
  backend: null,
  error: null,
  notes: [],
}
