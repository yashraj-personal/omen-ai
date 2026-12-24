export const TAU = Math.PI * 2

export const clamp = (value: number, min: number, max: number) => (value < min ? min : value > max ? max : value)

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)

export const easeOutBack = (t: number) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  const x = clamp(t, 0, 1)
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

export const rand = (min: number, max: number) => min + Math.random() * (max - min)

export const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1))

/** Deterministic pseudo-noise from summed sines, roughly -1..1. Keeps the snowbank organic across renders. */
export const seededNoise = (seed: number, x: number) =>
  Math.sin(x * 1.7 + seed * 1.31) * 0.52 + Math.sin(x * 3.3 + seed * 2.17) * 0.3 + Math.sin(x * 5.9 + seed * 0.77) * 0.18

export const hashUnit = (seed: number) => {
  const v = Math.sin(seed * 12.9898) * 43758.5453
  return v - Math.floor(v)
}
