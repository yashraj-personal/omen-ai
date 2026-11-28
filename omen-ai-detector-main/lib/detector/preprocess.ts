import { DETECTRA_MODEL } from './config'

export interface ResizePlan {
  width: number
  height: number
  cropX: number
  cropY: number
  crop: number
}

/** Shortest edge → `resize`, then center crop `crop`. Mirrors upstream engine.js exactly. */
export function planResize(srcWidth: number, srcHeight: number, resize: number = DETECTRA_MODEL.resize, crop: number = DETECTRA_MODEL.inputSize): ResizePlan {
  const scale = resize / Math.min(srcWidth, srcHeight)
  const width = Math.max(crop, Math.round(srcWidth * scale))
  const height = Math.max(crop, Math.round(srcHeight * scale))
  return { width, height, cropX: Math.floor((width - crop) / 2), cropY: Math.floor((height - crop) / 2), crop }
}

/** RGBA bytes → normalized float32 CHW (planar R, G, B). */
export function rgbaToChw(
  rgba: Uint8ClampedArray | Uint8Array,
  size: number,
  mean: readonly number[] = DETECTRA_MODEL.mean,
  std: readonly number[] = DETECTRA_MODEL.std,
) {
  const n = size * size
  if (rgba.length < n * 4) throw new Error('Pixel buffer is smaller than the crop.')
  const out = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    out[i] = (rgba[i * 4] / 255 - mean[0]) / std[0]
    out[n + i] = (rgba[i * 4 + 1] / 255 - mean[1]) / std[1]
    out[2 * n + i] = (rgba[i * 4 + 2] / 255 - mean[2]) / std[2]
  }
  return out
}

type Canvas2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

function makeContext(width: number, height: number): Canvas2D {
  if (typeof OffscreenCanvas !== 'undefined') {
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
    if (ctx) return ctx
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (ctx) return ctx
  }
  throw new Error('This browser cannot process images (no 2D canvas available).')
}

/** Decoded image (EXIF orientation already applied) → model input tensor data. */
export function preprocessImage(source: CanvasImageSource, srcWidth: number, srcHeight: number) {
  const plan = planResize(srcWidth, srcHeight)
  const ctx = makeContext(plan.width, plan.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, plan.width, plan.height)
  const { data } = ctx.getImageData(plan.cropX, plan.cropY, plan.crop, plan.crop)
  return rgbaToChw(data, plan.crop)
}
