/**
 * Detectra v3 — values copied verbatim from the upstream extension manifest
 * (github.com/ashhart/Detectra, extension/static/models.json) and the model
 * card at huggingface.co/TensorFold/detectra-v1. The download is pinned to an
 * immutable commit and verified against its SHA-256 before use.
 */
const REVISION = '2bbc31161daa46932e05ee6f96e7016ee817bbde'

export const DETECTRA_MODEL = {
  id: 'detectra-v3-vits16-384',
  name: 'Detectra v3',
  architecture: 'ViT-S/16 · 384px · fp16',
  repo: 'TensorFold/detectra-v1',
  revision: REVISION,
  url: `https://huggingface.co/TensorFold/detectra-v1/resolve/${REVISION}/model.onnx`,
  sha256: '1414b9aafaa01a644ed706224973f09b53a1388282104409862df9893b1b962b',
  bytes: 43_684_258,
  /** Eval transform: shortest edge → 440 (bilinear) → center crop 384 → ImageNet normalize. */
  resize: 440,
  inputSize: 384,
  mean: [0.485, 0.456, 0.406] as const,
  std: [0.229, 0.224, 0.225] as const,
  /** Platt scaling fitted upstream (eval/calibrate.py): p = sigmoid(a·logit + b). */
  calibration: { a: 1.121656, b: 0.506874 },
  license: 'MIT',
} as const

/** Decision thresholds used by the upstream extension UI. */
export const THRESHOLDS = { ai: 0.65, real: 0.35 } as const

export const MODEL_CACHE_NAME = 'omen-detector-models-v1'

export const DETECTOR_LIMITS = {
  maxBytes: 25 * 1024 * 1024,
  minSide: 32,
  maxAspectRatio: 20,
  accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
} as const
