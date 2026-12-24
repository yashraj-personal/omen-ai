import { clamp, easeOutBack, easeOutCubic, hashUnit, lerp, TAU } from './math'
import type { Palette, Snowman } from './types'

export interface SnowmanLayout {
  r0: number
  r1: number
  r2: number
  y0: number
  y1: number
  y2: number
}

/** Ball radii and resting centers relative to the snow surface (negative y is up). */
export function snowmanLayout(scale: number): SnowmanLayout {
  const r0 = 27 * scale
  const r1 = 19.5 * scale
  const r2 = 14.5 * scale
  const y0 = -r0 * 0.72
  const y1 = y0 - (r0 * 0.76 + r1 * 0.72)
  const y2 = y1 - (r1 * 0.74 + r2 * 0.7)
  return { r0, r1, r2, y0, y1, y2 }
}

export function snowmanBallCenters(sm: Snowman, surfaceY: number) {
  const layout = snowmanLayout(sm.scale)
  return [
    { x: sm.x, y: surfaceY + layout.y0, r: layout.r0 },
    { x: sm.x, y: surfaceY + layout.y1, r: layout.r1 },
    { x: sm.x, y: surfaceY + layout.y2, r: layout.r2 },
  ]
}

export interface BallPose {
  visible: boolean
  scale: number
  dy: number
  squash: number
}

/** Animation pose for a ball: the base pops in, upper balls drop and squash on landing. */
export function ballPose(sm: Snowman, index: number): BallPose {
  if (index >= sm.balls) return { visible: false, scale: 0, dy: 0, squash: 0 }
  const born = sm.ballBorn[index] ?? 0
  const t = sm.age - born
  if (t < 0) return { visible: false, scale: 0, dy: 0, squash: 0 }
  if (index === 0) {
    const p = clamp(t / 0.55, 0, 1)
    return { visible: true, scale: 0.5 + 0.5 * easeOutBack(p), dy: 0, squash: 0 }
  }
  const fallTime = 0.26
  if (t < fallTime) {
    const dropHeight = (sm.auto ? 46 : 32) * sm.scale + index * 6
    const p = clamp(t / fallTime, 0, 1)
    return { visible: true, scale: 1, dy: -dropHeight * (1 - p * p), squash: 0 }
  }
  const q = clamp((t - fallTime) / 0.34, 0, 1)
  return { visible: true, scale: 1, dy: 0, squash: q < 1 ? Math.sin(q * Math.PI) * 0.2 : 0 }
}

export function dressingProgress(sm: Snowman) {
  if (sm.dressStart < 0) return 0
  return clamp((sm.age - sm.dressStart) / 1.3, 0, 1)
}

const detail = (dress: number, at: number, duration = 0.28) => easeOutCubic(clamp((dress - at) / duration, 0, 1))

/** A shaded snowball with subtle rotating specks so rolling reads clearly. */
export function drawSnowball(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  squash: number,
  rot: number,
  palette: Palette,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1 + squash * 0.55, 1 - squash)

  const fill = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.06, 0, 0, r * 1.04)
  fill.addColorStop(0, palette.snow)
  fill.addColorStop(0.64, palette.snow)
  fill.addColorStop(0.92, palette.snowShade)
  fill.addColorStop(1, palette.snowShade)
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.fill()

  ctx.save()
  ctx.globalAlpha = 0.42
  ctx.strokeStyle = palette.snowShade
  ctx.lineWidth = Math.max(1, r * 0.06)
  ctx.beginPath()
  ctx.arc(0, 0, r - ctx.lineWidth * 0.5, Math.PI * 0.14, Math.PI * 0.86)
  ctx.stroke()
  if (r > 8) {
    ctx.globalAlpha = 0.4
    ctx.fillStyle = palette.snowShade
    for (let i = 0; i < 3; i++) {
      const angle = rot + i * 2.3 + r * 0.11
      const dist = r * (0.3 + 0.12 * i)
      ctx.beginPath()
      ctx.arc(Math.cos(angle) * dist * 0.7, Math.sin(angle) * dist * 0.55 + r * 0.22, Math.max(0.8, r * 0.055), 0, TAU)
      ctx.fill()
    }
  }
  ctx.restore()
  ctx.restore()
}

export function drawSnowman(
  ctx: CanvasRenderingContext2D,
  sm: Snowman,
  surfaceY: number,
  time: number,
  palette: Palette,
) {
  const layout = snowmanLayout(sm.scale)
  const { r0, r1, r2, y0, y1, y2 } = layout
  const poses = [ballPose(sm, 0), ballPose(sm, 1), ballPose(sm, 2)]
  const centers = [
    { x: 0, y: y0 + poses[0].dy },
    { x: 0, y: y1 + poses[1].dy },
    { x: 0, y: y2 + poses[2].dy },
  ]
  const dress = dressingProgress(sm)
  const sway = sm.wobble + Math.sin(time * 1.15 + sm.seed) * 0.012

  ctx.save()
  ctx.translate(sm.x, surfaceY)
  ctx.rotate(sway)

  // Twig arms sit behind the body balls.
  const armProgress = detail(dress, 0.42)
  if (armProgress > 0 && poses[1].visible) {
    const grow = easeOutBack(armProgress)
    ctx.strokeStyle = palette.twig
    ctx.lineWidth = Math.max(1.3, 1.9 * sm.scale)
    ctx.lineCap = 'round'
    const shoulderY = centers[1].y + r1 * 0.05
    for (const dir of [-1, 1] as const) {
      const spread = dir * (0.92 + hashUnit(sm.seed + dir) * 0.18)
      const sx = dir * r1 * 0.6
      const sy = shoulderY
      const ex = sx + spread * r1 * 1.28 * grow
      const ey = sy - r1 * (0.76 + hashUnit(sm.seed + dir + 3) * 0.22) * grow
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(ex, ey)
      ctx.stroke()
      const bx = lerp(sx, ex, 0.56)
      const by = lerp(sy, ey, 0.56)
      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.lineTo(bx + dir * r1 * 0.44 * grow, by - r1 * 0.46 * grow)
      ctx.stroke()
    }
  }

  if (poses[0].visible) {
    ctx.save()
    ctx.translate(centers[0].x, centers[0].y)
    drawSnowball(ctx, 0, 0, r0 * poses[0].scale, poses[0].squash, sm.rot, palette)
    ctx.restore()
  }
  if (poses[1].visible) {
    drawSnowball(ctx, centers[1].x, centers[1].y, r1 * poses[1].scale, poses[1].squash, sm.rot * 0.6, palette)
  }
  if (poses[2].visible) {
    drawSnowball(ctx, centers[2].x, centers[2].y, r2 * poses[2].scale, poses[2].squash, sm.rot * 0.4, palette)
  }

  // Face — drawn on the head ball.
  const head = centers[2]
  if (poses[2].visible && dress > 0) {
    const eyes = detail(dress, 0.02, 0.2)
    if (eyes > 0) {
      const blink = sm.blink
      const eyeX = r2 * 0.34
      const eyeY = head.y - r2 * 0.1
      const eyeW = r2 * 0.135 * eyes
      const eyeH = r2 * 0.15 * eyes * (1 - blink * 0.88)
      ctx.fillStyle = palette.ink
      for (const dir of [-1, 1] as const) {
        ctx.beginPath()
        ctx.ellipse(dir * eyeX, eyeY, eyeW, Math.max(0.4, eyeH), 0, 0, TAU)
        ctx.fill()
      }
      if (blink < 0.35) {
        ctx.fillStyle = palette.snow
        for (const dir of [-1, 1] as const) {
          ctx.beginPath()
          ctx.arc(dir * eyeX - eyeW * 0.32, eyeY - eyeH * 0.34, Math.max(0.5, eyeW * 0.32), 0, TAU)
          ctx.fill()
        }
      }
    }

    const nose = detail(dress, 0.15)
    if (nose > 0) {
      ctx.save()
      ctx.translate(r2 * 0.08, head.y + r2 * 0.08)
      ctx.rotate(0.16)
      ctx.scale(nose, nose)
      ctx.fillStyle = palette.carrot
      ctx.beginPath()
      ctx.moveTo(0, -r2 * 0.17)
      ctx.quadraticCurveTo(r2 * 0.55, -r2 * 0.06, r2 * 1.02, r2 * 0.12)
      ctx.quadraticCurveTo(r2 * 0.5, r2 * 0.16, 0, r2 * 0.18)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const smile = detail(dress, 0.27)
    if (smile > 0) {
      ctx.fillStyle = palette.ink
      for (let k = 0; k < 4; k++) {
        const u = k / 3
        const angle = Math.PI * (0.22 + u * 0.56)
        const px = Math.cos(angle) * r2 * 0.44
        const py = head.y + r2 * 0.17 + Math.sin(angle) * r2 * 0.34
        const dot = clamp((dress - 0.27 - k * 0.025) / 0.2, 0, 1)
        if (dot <= 0) continue
        ctx.globalAlpha = smile
        ctx.beginPath()
        ctx.arc(px, py, r2 * 0.075 * easeOutBack(dot), 0, TAU)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }

  // Scarf wraps the neck and its tail flutters.
  const scarf = detail(dress, 0.56, 0.42)
  if (scarf > 0 && poses[2].visible) {
    const neckY = head.y + r2 * 0.92
    const bandGrow = easeOutBack(clamp(scarf / 0.55, 0, 1))
    const bandRx = Math.max(0.5, r1 * 0.84 * bandGrow)
    const bandRy = r1 * 0.36
    ctx.save()
    ctx.strokeStyle = palette.scarf
    ctx.lineWidth = r2 * 0.52
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.ellipse(0, neckY - bandRy * 0.45, bandRx, bandRy, 0, Math.PI * 0.05, Math.PI * 0.95)
    ctx.stroke()

    const tail = easeOutCubic(clamp((scarf - 0.12) / 0.58, 0, 1))
    if (tail > 0) {
      const side = hashUnit(sm.seed * 3.1) > 0.5 ? 1 : -1
      const x0 = side * r1 * 0.58
      const startY = neckY + r1 * 0.08
      const len = r1 * 1.62 * tail
      const w = r2 * 0.5
      const sway = Math.sin(time * 2.6 + sm.seed) * r2 * 0.34 * tail + sm.wobble * r2 * 2.2
      ctx.fillStyle = palette.scarf
      ctx.beginPath()
      ctx.moveTo(x0 - w * 0.5, startY)
      ctx.bezierCurveTo(
        x0 - w * 0.5 + sway * 0.2,
        startY + len * 0.42,
        x0 - w * 0.5 + sway * 0.8,
        startY + len * 0.76,
        x0 - w * 0.5 + sway,
        startY + len,
      )
      ctx.quadraticCurveTo(x0 + sway + w * 0.12, startY + len + w * 0.8, x0 + w * 0.5 + sway, startY + len)
      ctx.bezierCurveTo(
        x0 + w * 0.5 + sway * 0.8,
        startY + len * 0.76,
        x0 + w * 0.5 + sway * 0.2,
        startY + len * 0.42,
        x0 + w * 0.5,
        startY,
      )
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = palette.ink
      ctx.globalAlpha = 0.14
      ctx.lineWidth = Math.max(1, w * 0.16)
      ctx.lineCap = 'butt'
      for (const stop of [0.6, 0.8]) {
        const xx = x0 + sway * stop * stop
        const yy = startY + len * stop
        ctx.beginPath()
        ctx.moveTo(xx - w * 0.4, yy)
        ctx.lineTo(xx + w * 0.4, yy)
        ctx.stroke()
      }
      ctx.restore()
    } else {
      ctx.restore()
    }
  }

  ctx.restore()
}
