import { clamp, easeOutCubic, lerp, seededNoise, smoothstep, TAU } from './math'
import type { Palette, Rect } from './types'

interface BankNode {
  fx: number
  base: number
  delay: number
  wob: number
  wobSpeed: number
}

/** The organic snowdrift that piles up along the top edge of the composer. */
export class SnowBank {
  left = 0
  width = 0
  shelfY = 0
  growTime = 0
  growth = 0
  maxHeight = 0

  private targetLeft = 0
  private targetWidth = 0
  private targetShelfY = 0
  private nodes: BankNode[] = []
  private heights: number[] = []
  private committed = false
  private seed = Math.random() * 1000

  get mature() {
    return this.growTime > 2.7
  }

  get right() {
    return this.left + this.width
  }

  get target() {
    return { left: this.targetLeft, width: this.targetWidth }
  }

  setTarget(rect: Rect, immediate = false) {
    const widthChanged =
      this.targetWidth > 0 && Math.abs(rect.width - this.targetWidth) / this.targetWidth > 0.3
    this.targetLeft = rect.left
    this.targetWidth = rect.width
    this.targetShelfY = rect.top
    if (immediate || !this.committed) {
      this.left = rect.left
      this.width = rect.width
      this.shelfY = rect.top
      this.committed = true
      this.rebuildNodes()
    } else if (widthChanged) {
      this.rebuildNodes()
    }
  }

  private rebuildNodes() {
    const count = clamp(Math.round(Math.max(120, this.targetWidth) / 26) + 1, 9, 33)
    this.nodes = []
    for (let i = 0; i < count; i++) {
      const fx = i / (count - 1)
      const edge = smoothstep(0, 0.05, Math.min(fx, 1 - fx))
      const taper = 0.26 + 0.74 * edge
      const noise = seededNoise(this.seed, fx * 6.4)
      const mound = (center: number, spread: number) => Math.exp(-(((fx - center) / spread) ** 2))
      const mounds = mound(0.13, 0.09) * 9 + mound(0.5, 0.12) * 13 + mound(0.87, 0.085) * 8
      const base = (13.5 + noise * 5.4 + mounds) * taper
      const delay = fx * 1.05 + (seededNoise(this.seed + 17, fx * 9.5) + 1) * 0.085
      this.nodes.push({
        fx,
        base: Math.max(2.5, base),
        delay,
        wob: seededNoise(this.seed + 5, fx * 12) * 6.28,
        wobSpeed: 0.65 + (seededNoise(this.seed + 31, fx * 4.5) + 1) * 0.22,
      })
    }
    this.heights = this.nodes.map(() => 0)
  }

  update(dt: number, time: number) {
    const k = 1 - Math.exp(-14 * dt)
    this.left = lerp(this.left, this.targetLeft, k)
    this.width = lerp(this.width, this.targetWidth, k)
    this.shelfY = lerp(this.shelfY, this.targetShelfY, k)
    this.growTime += dt

    const n = this.nodes.length
    if (!n) return
    const rise = 1 + 0.16 * easeOutCubic(clamp((this.growTime - 2.2) / 9, 0, 1))
    let maxH = 0.001
    for (let i = 0; i < n; i++) {
      const node = this.nodes[i]
      const g = smoothstep(0, 1, clamp((this.growTime - 0.25 - node.delay) / 0.9, 0, 1))
      const shimmer = 1 + Math.sin(time * node.wobSpeed + node.wob) * 0.03
      const h = node.base * g * rise * shimmer
      this.heights[i] = h
      if (h > maxH) maxH = h
    }
    this.maxHeight = maxH
    this.growth = clamp((this.growTime - 0.2) / 2.2, 0, 1)
  }

  heightAt(x: number) {
    const n = this.heights.length
    if (!n || this.width <= 0) return 0
    const px = (x - this.left) / this.width
    if (px < 0 || px > 1) return 0
    const pos = px * (n - 1)
    const i = Math.floor(pos)
    const next = Math.min(n - 1, i + 1)
    return lerp(this.heights[i], this.heights[next], pos - i)
  }

  /** World y of the top of the snow surface at x. */
  surfaceY(x: number) {
    return this.shelfY - this.heightAt(x)
  }

  draw(ctx: CanvasRenderingContext2D, time: number, palette: Palette) {
    const n = this.nodes.length
    if (n < 2 || this.maxHeight < 0.5) return
    const { left, width, shelfY } = this
    const right = left + width
    const lip = 4
    const bottom = shelfY + lip

    const pts: { x: number; y: number }[] = [{ x: left - 1, y: shelfY - this.heights[0] - 1 }]
    for (let i = 0; i < n; i++) pts.push({ x: left + this.nodes[i].fx * width, y: shelfY - this.heights[i] })
    pts.push({ x: right + 1, y: shelfY - this.heights[n - 1] - 1 })

    ctx.save()
    ctx.beginPath()
    ctx.moveTo(pts[0].x, bottom)
    ctx.quadraticCurveTo(pts[0].x, pts[0].y, pts[0].x + 2, pts[0].y)
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2
      const yc = (pts[i].y + pts[i + 1].y) / 2
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc)
    }
    const last = pts[pts.length - 1]
    ctx.quadraticCurveTo(last.x, last.y, last.x, last.y)
    ctx.lineTo(right + 1, bottom)
    ctx.closePath()
    ctx.shadowColor = palette.shadow
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 5
    const fill = ctx.createLinearGradient(0, shelfY - this.maxHeight, 0, bottom)
    fill.addColorStop(0, palette.snow)
    fill.addColorStop(0.55, palette.snow)
    fill.addColorStop(1, palette.snowShade)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.restore()

    ctx.save()
    ctx.strokeStyle = palette.rim
    ctx.lineWidth = 1.4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(left + 12, bottom - 1.1)
    ctx.lineTo(right - 12, bottom - 1.1)
    ctx.stroke()

    ctx.fillStyle = palette.snow
    for (let k = 0; k < 12; k++) {
      const fx = (k + 0.5) / 12
      const x = left + fx * width
      const h = this.heightAt(x)
      if (h < 6) continue
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 1.7 + k * 2.1))
      ctx.globalAlpha = 0.55 * twinkle
      ctx.beginPath()
      ctx.arc(x, shelfY - h * 0.5, 1.1, 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
}
