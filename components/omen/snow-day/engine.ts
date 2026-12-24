import { SnowBank } from './bank'
import { clamp, easeOutCubic, lerp, rand, TAU } from './math'
import { readPalette } from './palette'
import { drawSnowball, drawSnowman, snowmanBallCenters, snowmanLayout } from './snowman'
import type { Flake, LooseBall, Palette, Puff, Snowman } from './types'

const GRAVITY = 1900
const MIN_BALL_RADIUS = 11
const SCOOP_RADIUS = 15
const MAX_LOOSE = 6
const MAX_THROW_SPEED = 1500
const AUTO_GAP_MIN = 3.6
const AUTO_GAP_MAX = 5.8

interface PressState {
  kind: 'snowman' | 'ball' | 'bank'
  snowmanId: number
  ballId: number
  startX: number
  startY: number
  lastX: number
  lastY: number
  lastT: number
  vx: number
  vy: number
  dragging: boolean
  pointerId: number
}

interface HeldState {
  x: number
  y: number
  targetX: number
  targetY: number
  r: number
  targetR: number
  rot: number
  scoop: boolean
}

interface Hit {
  kind: 'snowman' | 'ball' | 'bank'
  snowmanId?: number
  ballId?: number
}

type BuildSpec = { fx: number; scale: number }

/**
 * Canvas simulation for the snow day easter egg: falling snow, a snowbank that grows on the composer,
 * snowmen that build themselves, and snowballs the visitor can grab, stack and throw.
 */
export class SnowEngine {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private palette: Palette = readPalette()
  private readonly reduced: boolean

  private dpr = 1
  private w = 0
  private h = 0
  private time = 0
  private raf = 0
  private lastFrame = 0
  private destroyed = false

  private bank = new SnowBank()
  private flakes: Flake[] = []
  private puffs: Puff[] = []
  private loose: LooseBall[] = []
  private snowmen: Snowman[] = []
  private nextId = 1

  private anchor: HTMLElement | null = null
  private anchorRo: ResizeObserver | null = null
  private anchorTimer = 0
  private themeObserver: MutationObserver | null = null

  private plan: BuildSpec[] = []
  private nextAutoAt = 2.9
  private nextLooseAt = 9

  private press: PressState | null = null
  private held: HeldState | null = null
  private cursor = ''
  private selectionLocked = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context is unavailable')
    this.ctx = ctx
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  start() {
    this.resize()
    this.flakes = this.reduced ? [] : this.createFlakes()
    this.themeObserver = new MutationObserver(() => {
      this.palette = readPalette()
    })
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-accent'] })
    window.addEventListener('resize', this.onResize)
    window.addEventListener('pointermove', this.onPointerMove, { passive: false })
    window.addEventListener('pointerdown', this.onPointerDown, true)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerUp)
    window.addEventListener('blur', this.onWindowBlur)
    window.addEventListener('touchmove', this.onTouchMove, { passive: false })
    document.addEventListener('mouseleave', this.onMouseLeave)
    this.readAnchor(true)
    if (this.reduced) this.setupStaticScene()
    this.lastFrame = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerdown', this.onPointerDown, true)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerUp)
    window.removeEventListener('blur', this.onWindowBlur)
    window.removeEventListener('touchmove', this.onTouchMove)
    document.removeEventListener('mouseleave', this.onMouseLeave)
    this.anchorRo?.disconnect()
    this.themeObserver?.disconnect()
    this.setCursor('')
    this.lockSelection(false)
  }

  // ---------------------------------------------------------------- setup

  private resize() {
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
  }

  private createFlakes(): Flake[] {
    const count = clamp(Math.round((this.w * this.h) / 8000), 80, 200)
    const flakes: Flake[] = []
    for (let i = 0; i < count; i++) {
      const near = Math.random() < 0.38
      flakes.push({
        x: rand(0, this.w),
        y: rand(-this.h * 0.4, this.h),
        r: near ? rand(1.4, 2.2) : rand(0.6, 1.3),
        vy: near ? rand(48, 82) : rand(26, 46),
        swayPhase: rand(0, TAU),
        swaySpeed: rand(0.4, 1.2),
        swayAmp: near ? rand(14, 28) : rand(6, 16),
        alpha: near ? rand(0.72, 0.95) : rand(0.35, 0.65),
        windFactor: near ? rand(0.8, 1.4) : rand(0.5, 1),
      })
    }
    return flakes
  }

  private readAnchor(immediate = false) {
    const el = document.querySelector<HTMLElement>('[data-snow-anchor]')
    if (el !== this.anchor) {
      this.anchorRo?.disconnect()
      this.anchor = el
      if (el && typeof ResizeObserver !== 'undefined') {
        this.anchorRo = new ResizeObserver(() => this.readAnchor())
        this.anchorRo.observe(el)
      }
    }
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width < 60) return
    const previous = this.bank.target
    this.bank.setTarget(
      { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height },
      immediate,
    )
    if (!immediate && previous.width > 0 && Math.abs(rect.width - previous.width) > 0.5) {
      const ratio = rect.width / previous.width
      for (const ball of this.loose) ball.x = rect.left + (ball.x - previous.left) * ratio
    }
    if (immediate) this.plan = this.computePlan()
  }

  private computePlan(): BuildSpec[] {
    const width = this.bank.width
    if (width < 420) {
      return [
        { fx: 0.36, scale: 0.84 },
        { fx: 0.72, scale: 0.76 },
      ]
    }
    if (width < 620) {
      return [
        { fx: 0.55, scale: 0.94 },
        { fx: 0.81, scale: 0.86 },
        { fx: 0.33, scale: 0.62 },
      ]
    }
    return [
      { fx: 0.64, scale: 1 },
      { fx: 0.86, scale: 0.9 },
      { fx: 0.49, scale: 0.64 },
      { fx: 0.3, scale: 0.74 },
    ]
  }

  /** Reduced motion: present a finished, calm scene with no falling snow or auto-building. */
  private setupStaticScene() {
    this.bank.growTime = 12
    this.plan = []
    const specs = this.computePlan()
    for (const spec of specs.slice(0, 2)) this.addCompletedSnowman(spec.fx, Math.min(1, spec.scale))
    this.nextAutoAt = Number.POSITIVE_INFINITY
    this.nextLooseAt = Number.POSITIVE_INFINITY
  }

  private addCompletedSnowman(fx: number, scale: number) {
    const x = this.bank.left + this.bank.width * fx
    this.snowmen.push({
      id: this.nextId++,
      fx,
      x,
      scale,
      seed: rand(0, 100),
      balls: 3,
      age: 10,
      auto: false,
      rollDuration: 0,
      rollFromFx: fx,
      ballBorn: [-10, -9.4, -8.8],
      dressStart: -9.2,
      wobble: 0,
      wobbleV: 0,
      blink: 0,
      blinkAt: -10,
      nextBlink: rand(2.5, 5),
      rot: 0,
      completed: true,
    })
  }

  // ---------------------------------------------------------------- loop

  private frame = (now: number) => {
    if (this.destroyed) return
    this.raf = requestAnimationFrame(this.frame)
    const dt = clamp((now - this.lastFrame) / 1000, 0.001, 0.033)
    this.lastFrame = now
    this.update(dt)
    this.draw()
  }

  private update(dt: number) {
    this.time += dt
    this.bank.update(dt, this.time)

    this.anchorTimer -= dt
    if (this.anchorTimer <= 0) {
      this.anchorTimer = 0.1
      this.readAnchor()
    }

    this.updateFlakes(dt)
    this.updateSnowmen(dt)
    if (!this.reduced) this.updateSchedule()
    this.updateLoose(dt)
    this.updateHeld(dt)
    this.updatePuffs(dt)
  }

  // ---------------------------------------------------------------- flakes

  private updateFlakes(dt: number) {
    if (!this.flakes.length) return
    const wind = 10 + 6 * Math.sin(this.time * 0.25)
    for (const f of this.flakes) {
      f.y += f.vy * dt
      f.x += (wind * f.windFactor + Math.sin(this.time * f.swaySpeed + f.swayPhase) * f.swayAmp) * dt
      if (f.y > this.h + 10) {
        f.y = -10
        f.x = rand(-20, this.w + 20)
      }
      if (f.x < -24) f.x += this.w + 48
      else if (f.x > this.w + 24) f.x -= this.w + 48
    }
  }

  // ---------------------------------------------------------------- snowmen

  private updateSnowmen(dt: number) {
    for (const sm of this.snowmen) {
      sm.age += dt
      const targetX = this.bank.left + this.bank.width * sm.fx
      if (sm.age < 0) {
        const p = clamp(1 + sm.age / sm.rollDuration, 0, 1)
        const fromX = this.bank.left + this.bank.width * sm.rollFromFx
        const previousX = sm.x
        sm.x = lerp(fromX, targetX, easeOutCubic(p))
        sm.rot += (sm.x - previousX) / Math.max(1, 27 * sm.scale)
        continue
      }
      sm.x = targetX
      if (sm.balls === 0) {
        sm.balls = 1
        this.puff(sm.x, this.bank.surfaceY(sm.x) - 6, 3, 38, 0.4)
      }
      if (sm.auto) {
        if (sm.balls < 2 && sm.age >= sm.ballBorn[1]) sm.balls = 2
        if (sm.balls < 3 && sm.age >= sm.ballBorn[2]) sm.balls = 3
      }
      if (!sm.completed && sm.dressStart >= 0 && sm.age - sm.dressStart >= 1.3) {
        sm.completed = true
        this.celebrate(sm)
      }
      sm.wobbleV += (-sm.wobble * 120 - sm.wobbleV * 8.5) * dt
      sm.wobble += sm.wobbleV * dt
      if (sm.age >= sm.nextBlink) {
        sm.blinkAt = sm.age
        sm.nextBlink = sm.age + rand(2.4, 5.6)
      }
      const bt = (sm.age - sm.blinkAt) / 0.16
      sm.blink = bt >= 0 && bt <= 1 ? Math.sin(bt * Math.PI) : 0
    }
  }

  private updateSchedule() {
    if (this.bank.mature && this.plan.length > 0 && this.time >= this.nextAutoAt) {
      const spec = this.plan.shift()
      if (spec) this.spawnAutoSnowman(spec.fx, spec.scale)
      this.nextAutoAt = this.time + rand(AUTO_GAP_MIN, AUTO_GAP_MAX)
    }
    if (this.plan.length === 0 && this.time >= this.nextLooseAt) {
      this.spawnRollingLoose()
      this.nextLooseAt = this.time + rand(7.5, 11.5)
    }
  }

  private spawnAutoSnowman(fx: number, scale: number) {
    const r0 = 27 * scale
    const inset = (r0 * 1.15 + 4) / Math.max(1, this.bank.width)
    const travel = Math.min(0.42, 190 / Math.max(1, this.bank.width))
    const dir = fx >= 0.5 ? -1 : 1
    const rollFromFx = clamp(fx + dir * travel, inset, 1 - inset)
    this.snowmen.push({
      id: this.nextId++,
      fx,
      x: this.bank.left + this.bank.width * rollFromFx,
      scale,
      seed: rand(0, 100),
      balls: 0,
      age: -1.25,
      auto: true,
      rollDuration: 1.25,
      rollFromFx,
      ballBorn: [0, 0.62, 1.24],
      dressStart: 1.9,
      wobble: 0,
      wobbleV: 0,
      blink: 0,
      blinkAt: -10,
      nextBlink: 2.6,
      rot: 0,
      completed: false,
    })
  }

  private spawnRollingLoose() {
    if (this.bank.width < 140 || this.loose.length >= 4) return
    const r = SCOOP_RADIUS
    const fromLeft = Math.random() < 0.5
    const x = fromLeft ? this.bank.left + r + 6 : this.bank.right - r - 6
    this.addLoose({
      id: this.nextId++,
      x,
      y: this.bank.surfaceY(x) - r * 0.68,
      vx: (fromLeft ? 1 : -1) * rand(120, 170),
      vy: 0,
      r,
      rot: rand(0, TAU),
      friction: 1.1,
      resting: true,
      auto: true,
      fromPlayer: false,
    })
  }

  private attachBall(sm: Snowman, ball: LooseBall) {
    sm.auto = false
    sm.balls = Math.min(3, sm.balls + 1)
    sm.ballBorn[sm.balls - 1] = sm.age
    sm.wobbleV += 1.4
    if (sm.balls >= 3) sm.dressStart = sm.age + 0.15
    this.puff(ball.x, ball.y, 4, 46, 0.4)
  }

  private collapseSnowman(sm: Snowman, source?: LooseBall) {
    const index = this.snowmen.indexOf(sm)
    if (index >= 0) this.snowmen.splice(index, 1)
    const surfaceY = this.bank.surfaceY(sm.x)
    const layout = snowmanLayout(sm.scale)
    const radii = [layout.r0, layout.r1, layout.r2]
    const offsets = [layout.y0, layout.y1, layout.y2]
    const count = Math.min(sm.balls, 3)
    for (let i = 0; i < count; i++) {
      this.addLoose({
        id: this.nextId++,
        x: sm.x + rand(-10, 10),
        y: surfaceY + offsets[i],
        vx: rand(-150, 150) + (source ? source.vx * 0.16 : 0),
        vy: rand(-360, -160) + (source ? source.vy * 0.14 : 0),
        r: Math.max(MIN_BALL_RADIUS, radii[i] * 0.86),
        rot: rand(0, TAU),
        friction: 2.2,
        resting: false,
        auto: false,
        fromPlayer: false,
      })
    }
    this.puff(sm.x, surfaceY - layout.r0 * 1.6, 14, 150, 0.7)
    if (sm.auto) {
      this.plan.push({ fx: sm.fx, scale: sm.scale })
      this.nextAutoAt = Math.min(this.nextAutoAt, this.time + 8)
    }
  }

  private mergeLooseIntoStack(landing: LooseBall, base: LooseBall) {
    const fx = clamp((base.x - this.bank.left) / Math.max(1, this.bank.width), 0.1, 0.9)
    const scale = clamp(Math.max(base.r, landing.r) / 25, 0.72, 1.04)
    const sm: Snowman = {
      id: this.nextId++,
      fx,
      x: base.x,
      scale,
      seed: rand(0, 100),
      balls: 2,
      age: 0,
      auto: false,
      rollDuration: 0,
      rollFromFx: fx,
      ballBorn: [-1, 0, 0],
      dressStart: -1,
      wobble: 0,
      wobbleV: 1.8,
      blink: 0,
      blinkAt: -10,
      nextBlink: rand(2.5, 5),
      rot: 0,
      completed: false,
    }
    this.snowmen.push(sm)
    this.puff(base.x, this.bank.surfaceY(base.x) - 34 * scale, 6, 70, 0.5)
  }

  private celebrate(sm: Snowman) {
    const top = this.bank.surfaceY(sm.x) - 96 * sm.scale
    for (let i = 0; i < 7; i++) {
      this.puffs.push({
        x: sm.x + rand(-28, 28),
        y: top + rand(-8, 16),
        vx: rand(-26, 26),
        vy: rand(-90, -40),
        r: rand(2.2, 3.4),
        life: 0,
        maxLife: rand(0.7, 1.1),
        gravity: -40,
        spin: rand(-4, 4),
        kind: 'spark',
      })
    }
    sm.wobbleV += 2.2
  }

  // ---------------------------------------------------------------- loose balls

  private addLoose(ball: LooseBall) {
    this.loose.push(ball)
    while (this.loose.length > MAX_LOOSE) {
      const victim = this.loose.findIndex((b) => b.resting && b !== ball)
      this.loose.splice(victim >= 0 ? victim : 0, 1)
    }
  }

  private removeLoose(ball: LooseBall) {
    const i = this.loose.indexOf(ball)
    if (i >= 0) this.loose.splice(i, 1)
  }

  private updateLoose(dt: number) {
    const bank = this.bank
    for (const b of [...this.loose]) {
      if (!this.loose.includes(b)) continue
      if (b.resting) {
        const onBank = b.x > bank.left + 1 && b.x < bank.right - 1 && bank.growth > 0.08
        if (!onBank) {
          b.resting = false
        } else {
          b.y = bank.surfaceY(b.x) - b.r * 0.68
          b.vx *= Math.exp(-b.friction * dt)
          if (Math.abs(b.vx) < 5) b.vx = 0
          b.x += b.vx * dt
          b.rot += (b.vx / Math.max(1, b.r)) * dt
          if (Math.abs(b.vx) > 30) {
            if (this.collideSnowmen(b)) continue
            if (this.collideLooseBalls(b)) continue
          }
          continue
        }
      }

      b.vy += GRAVITY * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.rot += (b.vx / Math.max(1, b.r)) * dt

      if (this.collideSnowmen(b)) continue
      if (this.collideLooseBalls(b)) continue

      const inside = b.x > bank.left + 3 && b.x < bank.right - 3 && bank.growth > 0.08
      if (inside) {
        const ground = bank.surfaceY(b.x) - b.r * 0.68
        if (b.y >= ground) {
          b.y = ground
          if (b.vy > 170) {
            b.vy = -b.vy * 0.34
            b.vx *= 0.86
            this.puff(b.x, b.y + b.r * 0.5, 2, 24, 0.35)
        } else {
          b.vy = 0
          b.resting = true
          b.fromPlayer = false
        }
        }
      } else if (b.y > this.h + 70 || b.x < -110 || b.x > this.w + 110 || b.y < -this.h * 2) {
        this.removeLoose(b)
      }
    }
  }

  /** Returns true when the ball was consumed (stacked onto a snowman). */
  private collideSnowmen(b: LooseBall): boolean {
    const speed = Math.hypot(b.vx, b.vy)
    for (let s = this.snowmen.length - 1; s >= 0; s--) {
      const sm = this.snowmen[s]
      if (sm.age < 0 || sm.balls === 0) continue
      const surfaceY = this.bank.surfaceY(sm.x)
      const centers = snowmanBallCenters(sm, surfaceY)
      for (let i = Math.min(sm.balls, 3) - 1; i >= 0; i--) {
        const c = centers[i]
        const dx = b.x - c.x
        const dy = b.y - c.y
        const minDist = b.r * 0.78 + c.r * 0.86
        const d2 = dx * dx + dy * dy
        if (d2 >= minDist * minDist) continue

        const fromAbove = dy < -c.r * 0.15 && b.vy > -60 && speed < 560
        const playerKnock = b.fromPlayer && speed > 460
        // A finished snowman topples when the visitor hits it or drops another ball on it.
        // Ambient rolling snowballs only bump it so the scene never collapses on its own.
        const toppledByHit = sm.balls >= 3 && (b.fromPlayer || fromAbove)
        if (toppledByHit || playerKnock) {
          this.collapseSnowman(sm, b)
          b.vx *= -0.32
          b.vy = -Math.abs(b.vy) * 0.28 - 50
          b.fromPlayer = false
          return false
        }
        if (fromAbove && sm.balls < 3) {
          this.attachBall(sm, b)
          this.removeLoose(b)
          return true
        }
        b.fromPlayer = false
        const d = Math.sqrt(d2) || 1
        const nx = dx / d
        const ny = dy / d
        const overlap = minDist - d
        b.x += nx * overlap
        b.y += ny * overlap
        const vn = b.vx * nx + b.vy * ny
        if (vn < 0) {
          b.vx -= 1.45 * vn * nx
          b.vy -= 1.45 * vn * ny
          b.vx *= 0.7
          b.vy *= 0.7
        }
        sm.wobbleV += clamp(speed * 0.006, 0.6, 4)
        this.puff(b.x, b.y, 3, 36, 0.4)
        return false
      }
    }
    return false
  }

  /** Returns true when the ball merged with another resting snowball. */
  private collideLooseBalls(b: LooseBall): boolean {
    for (const other of [...this.loose]) {
      if (other === b || !this.loose.includes(other)) continue
      const dx = b.x - other.x
      const dy = b.y - other.y
      const minDist = b.r * 0.82 + other.r * 0.82
      const d2 = dx * dx + dy * dy
      if (d2 >= minDist * minDist) continue
      const speed = Math.hypot(b.vx, b.vy)
      if (other.resting && b.vy > 60 && dy < 0 && speed < 750) {
        this.removeLoose(b)
        this.removeLoose(other)
        this.mergeLooseIntoStack(b, other)
        return true
      }
      if (!other.resting) continue
      const d = Math.sqrt(d2) || 1
      const nx = dx / d
      const ny = dy / d
      const overlap = minDist - d
      b.x += nx * overlap
      b.y += ny * overlap
      const vn = b.vx * nx + b.vy * ny
      if (vn < 0) {
        b.vx -= 1.4 * vn * nx
        b.vy -= 1.4 * vn * ny
      }
      if (Math.abs(b.vx) > 30) other.vx += b.vx * 0.6
    }
    return false
  }

  // ---------------------------------------------------------------- held ball

  private updateHeld(dt: number) {
    const h = this.held
    if (!h) return
    const k = 1 - Math.exp(-30 * dt)
    const prevX = h.x
    h.x = lerp(h.x, h.targetX, k)
    h.y = lerp(h.y, h.targetY, k)
    h.rot += ((h.x - prevX) / Math.max(6, h.r)) * 0.7
    if (h.scoop) {
      h.r = lerp(h.r, h.targetR, 1 - Math.exp(-7 * dt))
      if (h.r >= h.targetR - 0.25) {
        h.r = h.targetR
        h.scoop = false
      }
    }
  }

  private startHeld(x: number, y: number, r: number, scoop: boolean) {
    this.held = { x, y, targetX: x, targetY: y, r, targetR: SCOOP_RADIUS, rot: 0, scoop }
    this.lockSelection(true)
    this.setCursor('grabbing')
  }

  private releaseHeld(press: PressState) {
    const h = this.held
    if (!h) return
    this.held = null
    const idle = Math.max(0, (performance.now() - press.lastT) / 1000)
    const decay = Math.exp(-9 * idle)
    let vx = press.vx * decay
    let vy = press.vy * decay
    const speed = Math.hypot(vx, vy)
    if (speed > MAX_THROW_SPEED) {
      vx = (vx / speed) * MAX_THROW_SPEED
      vy = (vy / speed) * MAX_THROW_SPEED
    }
    if (speed < 60) {
      vx = 0
      vy = 0
    }
    this.addLoose({
      id: this.nextId++,
      x: h.x,
      y: h.y,
      vx,
      vy,
      r: Math.max(MIN_BALL_RADIUS, h.r),
      rot: h.rot,
      friction: 2.4,
      resting: false,
      auto: false,
      fromPlayer: true,
    })
    this.lockSelection(false)
  }

  private lockSelection(lock: boolean) {
    if (this.selectionLocked === lock) return
    this.selectionLocked = lock
    document.body.style.setProperty('user-select', lock ? 'none' : '')
    document.body.style.setProperty('-webkit-user-select', lock ? 'none' : '')
  }

  // ---------------------------------------------------------------- puffs

  private puff(x: number, y: number, count: number, speed: number, life: number) {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, TAU)
      const sp = rand(speed * 0.3, speed)
      this.puffs.push({
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(angle) * sp,
        vy: Math.sin(angle) * sp - rand(10, 40),
        r: rand(1.5, 4),
        life: 0,
        maxLife: rand(life * 0.7, life * 1.3),
        gravity: 520,
        spin: 0,
        kind: 'puff',
      })
    }
  }

  private updatePuffs(dt: number) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]
      p.life += dt
      if (p.life >= p.maxLife) {
        this.puffs.splice(i, 1)
        continue
      }
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= Math.exp(-1.2 * dt)
      if (p.kind === 'spark') p.vy *= Math.exp(-0.6 * dt)
    }
  }

  // ---------------------------------------------------------------- pointer input

  private hitTest(x: number, y: number): Hit | null {
    for (let s = this.snowmen.length - 1; s >= 0; s--) {
      const sm = this.snowmen[s]
      if (sm.age < 0 || sm.balls === 0) continue
      const centers = snowmanBallCenters(sm, this.bank.surfaceY(sm.x))
      for (let i = Math.min(sm.balls, 3) - 1; i >= 0; i--) {
        const c = centers[i]
        if (Math.hypot(x - c.x, y - c.y) <= c.r + 4) return { kind: 'snowman', snowmanId: sm.id }
      }
    }
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const b = this.loose[i]
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 5) return { kind: 'ball', ballId: b.id }
    }
    if (this.bank.growth > 0.35 && x > this.bank.left && x < this.bank.right) {
      const top = this.bank.surfaceY(x)
      if (y >= top - 5 && y <= this.bank.shelfY + 4) return { kind: 'bank' }
    }
    return null
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.press || this.held) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const hit = this.hitTest(e.clientX, e.clientY)
    if (!hit) return
    e.preventDefault()
    e.stopPropagation()
    this.press = {
      kind: hit.kind,
      snowmanId: hit.snowmanId ?? 0,
      ballId: hit.ballId ?? 0,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: e.timeStamp,
      vx: 0,
      vy: 0,
      dragging: false,
      pointerId: e.pointerId,
    }
    this.setCursor('grabbing')
  }

  private onPointerMove = (e: PointerEvent) => {
    const press = this.press
    if (press) {
      const dt = Math.max(1, e.timeStamp - press.lastT) / 1000
      const ivx = clamp((e.clientX - press.lastX) / dt, -MAX_THROW_SPEED, MAX_THROW_SPEED)
      const ivy = clamp((e.clientY - press.lastY) / dt, -MAX_THROW_SPEED, MAX_THROW_SPEED)
      press.vx = lerp(press.vx, ivx, 0.6)
      press.vy = lerp(press.vy, ivy, 0.6)
      press.lastX = e.clientX
      press.lastY = e.clientY
      press.lastT = e.timeStamp
      if (!press.dragging && Math.hypot(e.clientX - press.startX, e.clientY - press.startY) > 5) {
        this.beginDrag(press)
      }
      if (press.dragging && this.held) {
        this.held.targetX = e.clientX
        this.held.targetY = e.clientY - Math.min(10, this.held.r * 0.5)
        if (e.cancelable) e.preventDefault()
      }
      return
    }
    if (this.held) return
    if (!this.press) {
      const hit = this.hitTest(e.clientX, e.clientY)
      this.setCursor(hit ? 'grab' : '')
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    const press = this.press
    if (!press || press.pointerId !== e.pointerId) return
    this.press = null
    if (press.dragging) {
      this.releaseHeld(press)
    } else {
      this.poke(press)
    }
    const hit = this.hitTest(e.clientX, e.clientY)
    this.setCursor(hit ? 'grab' : '')
  }

  private onWindowBlur = () => {
    if (this.press && this.held) {
      const press = this.press
      press.vx = 0
      press.vy = 0
      this.press = null
      this.releaseHeld(press)
    }
    this.press = null
    this.setCursor('')
  }

  private onMouseLeave = () => {
    if (!this.press && !this.held) this.setCursor('')
  }

  private onTouchMove = (e: TouchEvent) => {
    if (this.press?.dragging && this.held && e.cancelable) e.preventDefault()
  }

  private onResize = () => {
    this.resize()
    this.flakes = this.reduced ? [] : this.createFlakes()
    this.readAnchor()
  }

  private beginDrag(press: PressState) {
    press.dragging = true
    if (press.kind === 'snowman') {
      const sm = this.snowmen.find((s) => s.id === press.snowmanId)
      if (!sm || sm.age < 0 || sm.balls === 0) return
      const top = Math.min(sm.balls, 3) - 1
      const centers = snowmanBallCenters(sm, this.bank.surfaceY(sm.x))
      const c = centers[top]
      sm.balls = top
      sm.auto = false
      sm.dressStart = -1
      sm.completed = false
      sm.wobbleV += 2.6
      if (sm.balls === 0) {
        const index = this.snowmen.indexOf(sm)
        if (index >= 0) this.snowmen.splice(index, 1)
      }
      this.puff(c.x, c.y + c.r * 0.4, 4, 46, 0.45)
      this.startHeld(c.x, c.y, Math.max(MIN_BALL_RADIUS, c.r), false)
      this.held!.targetX = press.lastX
      this.held!.targetY = press.lastY - Math.min(10, this.held!.r * 0.5)
    } else if (press.kind === 'ball') {
      const ball = this.loose.find((b) => b.id === press.ballId)
      if (!ball) return
      this.removeLoose(ball)
      this.startHeld(ball.x, ball.y, ball.r, false)
      this.held!.targetX = press.lastX
      this.held!.targetY = press.lastY - Math.min(10, this.held!.r * 0.5)
    } else {
      this.startHeld(press.lastX, press.lastY, 8, true)
      this.puff(press.lastX, press.lastY, 4, 36, 0.4)
    }
  }

  private poke(press: PressState) {
    if (press.kind === 'snowman') {
      const sm = this.snowmen.find((s) => s.id === press.snowmanId)
      if (!sm) return
      sm.wobbleV += 5.5
      sm.nextBlink = sm.age
      const centers = snowmanBallCenters(sm, this.bank.surfaceY(sm.x))
      const head = centers[2]
      this.puff(head.x, head.y - head.r * 0.5, 4, 34, 0.45)
    } else if (press.kind === 'ball') {
      const ball = this.loose.find((b) => b.id === press.ballId)
      if (!ball) return
      ball.resting = false
      ball.vy = -280
      ball.vx = rand(-70, 70)
      this.puff(ball.x, ball.y + ball.r * 0.5, 3, 34, 0.4)
    } else {
      this.puff(press.startX, this.bank.surfaceY(press.startX), 4, 34, 0.4)
    }
  }

  private setCursor(cursor: string) {
    if (this.cursor === cursor) return
    this.cursor = cursor
    document.documentElement.style.cursor = cursor
  }

  // ---------------------------------------------------------------- render

  private draw() {
    const ctx = this.ctx
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)

    if (this.bank.growth > 0.001) this.bank.draw(ctx, this.time, this.palette)

    for (const b of this.loose) drawSnowball(ctx, b.x, b.y, b.r, 0, b.rot, this.palette)

    for (const sm of this.snowmen) {
      if (sm.age < 0) {
        const r = 27 * sm.scale
        const y = this.bank.surfaceY(sm.x) - r * 0.72
        drawSnowball(ctx, sm.x, y, r, 0, sm.rot, this.palette)
      } else {
        drawSnowman(ctx, sm, this.bank.surfaceY(sm.x), this.time, this.palette)
      }
    }

    for (const p of this.puffs) this.drawPuff(p)

    if (this.held) {
      ctx.save()
      ctx.shadowColor = this.palette.shadow
      ctx.shadowBlur = 16
      ctx.shadowOffsetY = 7
      drawSnowball(ctx, this.held.x, this.held.y, this.held.r, 0, this.held.rot, this.palette)
      ctx.restore()
    }

    if (this.flakes.length) {
      ctx.fillStyle = this.palette.snow
      for (const f of this.flakes) {
        ctx.globalAlpha = f.alpha
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, TAU)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }

  private drawPuff(p: Puff) {
    const ctx = this.ctx
    const t = clamp(p.life / p.maxLife, 0, 1)
    ctx.save()
    if (p.kind === 'spark') {
      const r = p.r * (1 - t * 0.3)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.spin * p.life)
      ctx.globalAlpha = (1 - t) * 0.95
      ctx.fillStyle = this.palette.snow
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU
        const rr = i % 2 === 0 ? r : r * 0.32
        const px = Math.cos(a) * rr
        const py = Math.sin(a) * rr
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
    } else {
      ctx.globalAlpha = (1 - t) * 0.9
      ctx.fillStyle = this.palette.snow
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r * (0.65 + (1 - t) * 0.85), 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
}
