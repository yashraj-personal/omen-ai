'use client'

import { useEffect, useRef } from 'react'

// canvas room around the composer
const TOP = 260, PAD = 70, BELOW = 40
// snow: column width, resting depth, deepest mound, thin film that can't be scraped off
const STEP = 4, REST = 8, MAX_SNOW = 38, FILM = 2.5
// snowballs
const MIN_R = 6, MAX_R = 22, MAX_BALLS = 15
// physics (px and seconds)
const GRAVITY = 1500, DT = 1 / 120, SMASH = 750, MAX_THROW = 1100, WAVE = 2.2
// speeds that bring a stack down: thrown sideways, dropped on it, or swiped with a held ball
const SIDE_HIT = 220, DROP_HIT = 430, SWIPE = 350

type Ball = {
  x: number; y: number; vx: number; vy: number; r: number
  on: Ball | null; lean: number; spin: number; seed: number; squash: number
  age: number; yaw: number; pitch: number
  px: number; py: number // position one tick ago, for smooth drawing
  fuse: number; hx: number; hy: number // seconds until it breaks (-1 = intact) and the blow that did it
  wave: number; nextWave: number; side: number
}
type Kind = 'lump' | 'dust' | 'coal' | 'carrot' | 'arm' | 'scarf'
type Bit = { kind: Kind; px: number; py: number; x: number; y: number; vx: number; vy: number; r: number; give: number; life: number; angle: number; turn: number; seed: number; hopped: boolean }
type Scene = { width: number; snow: number[]; balls: Ball[] }

// keeps your snowman alive when the composer moves from the welcome screen into the chat
let saved: Scene | null = null

const CSS = `
@keyframes omen-fall{0%{transform:translate3d(0,-12px,0)}25%{transform:translate3d(14px,26vh,0)}50%{transform:translate3d(-6px,53vh,0)}75%{transform:translate3d(16px,80vh,0)}100%{transform:translate3d(2px,108vh,0)}}
html[data-omen-animations='off'] .omen-snow,html[data-omen-animations='reduced'] .omen-flakes{display:none}
`

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const ease = (v: number) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t) }

/**
 * Wrap the composer: snow settles on its top edge. Drag through it to roll snowballs,
 * stack them into a snowman, tap the snowman to make it wave.
 * Set `active={false}` (while a reply is streaming) to fade it out and pause it.
 */
export function SnowPile({ children, active = true }: { children: React.ReactNode; active?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)
  const sync = useRef<() => void>(() => {})

  useEffect(() => {
    activeRef.current = active
    sync.current()
  }, [active])

  useEffect(() => {
    const box = wrap.current!, el = canvas.current!, ctx = el.getContext('2d')!
    const area: HTMLElement = box.closest('main') ?? document.body
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const mode = () => document.documentElement.dataset.omenAnimations

    let width = 0, radius = 24, ratio = 0
    let snow: number[] = [], balls: Ball[] = [], bits: Bit[] = []
    let raf = 0, last = 0, lag = 0, clock = 0, ticks = 0, drawn = 0, stirred = 0
    let pointer: { x: number; y: number } | null = null
    let press: { ball: Ball; x: number; y: number } | null = null
    let held: Ball | null = null
    let hovered: Ball | null = null
    let trail: { x: number; y: number; t: number }[] = []
    let cursor = ''

    /* ───────────── snow surface ───────────── */

    const corner = (x: number) => {
      const d = radius - clamp(x, 0, width - x)
      return d > 0 ? radius - Math.sqrt(Math.max(0, radius * radius - d * d)) : 0
    }
    const column = (i: number) => snow[clamp(i, 0, snow.length - 1)] ?? 0
    const depth = (x: number) => {
      const i = Math.floor(x / STEP), t = x / STEP - i
      return column(i) * (1 - t) + column(i + 1) * t
    }
    const surface = (x: number) => TOP + corner(x) - depth(x)

    const mound = (at: number, spread: number, amount: number, cap = MAX_SNOW) => {
      const end = Math.min(snow.length - 1, Math.ceil(at + spread * 3))
      for (let i = Math.max(0, Math.floor(at - spread * 3)); i <= end; i++) {
        if (snow[i] < cap) snow[i] = Math.min(cap, snow[i] + amount * Math.exp(-(((i - at) / spread) ** 2)))
      }
    }
    // steep piles slide down until they look like soft mounds
    // sweep direction alternates, otherwise piles slowly creep to one side
    let flip = false
    const relax = () => {
      flip = !flip
      for (let n = 0; n < snow.length - 1; n++) {
        const i = flip ? n : snow.length - 2 - n
        const d = snow[i] - snow[i + 1]
        if (Math.abs(d) <= 2.6) continue
        const slide = (Math.abs(d) - 2.6) * 0.25 * Math.sign(d)
        snow[i] -= slide
        snow[i + 1] += slide
      }
    }

    /* ───────────── balls and stacks ───────────── */

    // height of a ball's centre resting here: the whole underside touches, not just the middle
    const floorAt = (x: number, r: number) => {
      let y = surface(x) - r * 0.86
      for (let k = -3; k <= 3; k++) {
        const dx = (r * k) / 4, at = x + dx
        if (at >= 0 && at <= width) y = Math.min(y, surface(at) - Math.sqrt(r * r - dx * dx) * 0.86)
      }
      return y
    }

    const above = (b: Ball) => balls.find((t) => t.on === b)
    const foot = (b: Ball): Ball => (b.on ? foot(b.on) : b)
    const head = (b: Ball): Ball => { const t = above(b); return t ? head(t) : b }
    const level = (b: Ball): number => (b.on ? 1 + level(b.on) : 0)
    const weight = (b: Ball) => { let m = 0; for (let t: Ball | undefined = b; t; t = above(t)) m += t.r * t.r; return m }

    const makeBall = (x: number, y: number): Ball => ({
      x, y, px: x, py: y, fuse: -1, hx: 0, hy: 0, vx: 0, vy: 0, r: MIN_R, on: null, lean: 0, spin: 0, seed: Math.random() * 9, squash: 0,
      age: 0, yaw: 0, pitch: 0, wave: -1, nextWave: 0, side: 1,
    })

    const topple = (b: Ball) => {
      for (let t = above(b); t; ) {
        const next = above(t)
        t.on = null
        t.wave = -1
        t.vx += (Math.random() - 0.5) * 70
        t = next
      }
    }
    const remove = (b: Ball) => {
      topple(b)
      balls = balls.filter((t) => t !== b)
    }

    const quiet = () => calm.matches || mode() === 'reduced'
    const spawn = (kind: Kind, x: number, y: number, r: number, vx: number, vy: number, more: Partial<Bit> = {}) => {
      bits.push({ kind, x, y, px: x, py: y, r, vx, vy, give: 0, life: 99, angle: 0, turn: (Math.random() - 0.5) * 9, seed: Math.random() * 9, hopped: false, ...more })
    }
    // little clouds of powder; capped so a big pile-up stays cheap
    const puff = (x: number, y: number, n: number, speed: number) => {
      if (quiet() || bits.length > 260) return
      for (let i = 0; i < n; i++) spawn('dust', x, y, 0.6 + Math.random() * 1.1, (Math.random() - 0.5) * speed * 2, -Math.random() * speed, { life: 0.3 + Math.random() * 0.4 })
    }

    // packed snow breaks into lumps plus powder, carried along by the blow
    const shatter = (b: Ball) => {
      remove(b)
      const lumps = Array.from({ length: Math.round(4 + b.r * 0.4) }, () => b.r * (0.16 + Math.random() * 0.3))
      const area = lumps.reduce((sum, r) => sum + r * r, 0)
      const fleck = (kind: Kind, r: number, give: number, life: number) => {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * b.r * 0.8
        const cos = Math.cos(a), sin = Math.sin(a)
        spawn(kind, b.x + cos * d, b.y + sin * d, r,
          b.vx * 0.3 + b.hx * 0.4 * (0.3 + Math.random()) + cos * (15 + Math.random() * 55),
          b.vy * 0.15 + b.hy * 0.15 + sin * 35 - Math.random() * 70, { give, life, angle: a })
      }
      for (const r of lumps) fleck('lump', r, (b.r * b.r * 1.2 * r * r) / (area * 3.5), 99)
      if (!quiet() && bits.length < 260) for (let i = 0; i < b.r * 1.4; i++) fleck('dust', 0.6 + Math.random() * 1.2, 0, 0.35 + Math.random() * 0.45)
    }

    const stacked = (b: Ball) => !!b.on || !!above(b)
    const burst = (b: Ball, hx: number, hy: number, delay = 0) => {
      if (b.fuse >= 0) return
      b.fuse = delay
      b.hx = clamp(hx, -450, 450)
      b.hy = clamp(hy, -450, 450)
    }
    const undress = (stack: Ball[], hx: number) => {
      const top = stack[stack.length - 1], neck = stack[stack.length - 2]
      const life = { life: 2.2 }
      if (top.age > 0.5) {
        for (const s of [-1, 1]) spawn('coal', top.x + s * top.r * 0.35, top.y - top.r * 0.2, top.r * 0.11, s * 40 + hx * 0.3, -90, life)
        spawn('carrot', top.x, top.y + top.r * 0.1, top.r, hx * 0.35, -110, life)
      }
      if (top.age > 0.8) for (const s of [-1, 1]) spawn('arm', neck.x + s * neck.r * 1.3, neck.y, neck.r, s * 60 + hx * 0.25, -70, { life: 2.2, angle: s > 0 ? -0.42 : Math.PI + 0.42 })
      if (stack.length > 2 && top.age > 0.7) spawn('scarf', top.x, top.y + top.r * 0.8, top.r, hx * 0.2, -50, life)
    }
    // the whole tower gives way, starting at the ball that was hit and spreading outwards
    const collapse = (hit: Ball, hx: number, hy: number) => {
      const stack: Ball[] = []
      for (let t: Ball | undefined = foot(hit); t; t = above(t)) stack.push(t)
      const at = stack.indexOf(hit)
      if (stack.length > 1 && !quiet()) undress(stack, clamp(hx, -450, 450))
      stack.forEach((t, i) => burst(t, hx, hy, Math.abs(i - at) * 0.07))
      for (const t of stack) { t.on = null; t.wave = -1; t.vx += t.hx * 0.2 }
    }

    // put `b` on top of `o`. Three is the limit: a fourth brings everything down
    const land = (b: Ball, o: Ball) => {
      if (level(o) >= 2) { collapse(o, 0, 120); burst(b, 0, 120); return }
      if (b.r > o.r * 1.12 + 1) return burst(b, 0, 0)
      b.on = o
      b.lean = clamp(b.x - o.x, -o.r * 0.16, o.r * 0.16)
      b.age = 0
      b.nextWave = 0.9
      b.wave = o.wave = -1
      o.squash = 0.12
      puff(o.x, o.y - o.r * 0.85, 6, 60)
    }

    // loose snow under a rolling ball becomes part of the ball
    const gather = (b: Ball, share = 0.6) => {
      const reach = b.r * 0.8
      const end = Math.min(snow.length - 1, (b.x + reach) / STEP)
      for (let i = Math.max(0, Math.ceil((b.x - reach) / STEP)); i <= end; i++) {
        if (b.r >= MAX_R) return
        const take = Math.max(0, snow[i] - FILM) * share
        snow[i] -= take
        b.r = Math.min(MAX_R, Math.sqrt(b.r * b.r + (take * STEP) / 5.5))
      }
    }

    const startWave = (top: Ball) => {
      if (top.wave >= 0) return
      top.side = pointer && pointer.x < top.x ? -1 : 1
      top.wave = 0
    }

    /* ───────────── physics ───────────── */

    const roll = (b: Ball) => {
      b.vy += GRAVITY * DT
      b.x += b.vx * DT
      b.y += b.vy * DT
      b.spin += (b.vx * DT) / b.r
      if (b.x < 0 || b.x > width) return
      const floor = floorAt(b.x, b.r)
      if (b.y < floor) return
      const slope = (floorAt(b.x + 3, b.r) - floorAt(b.x - 3, b.r)) / 6
      const len = Math.hypot(slope, 1), nx = slope / len, ny = -1 / len
      let into = b.vx * nx + b.vy * ny
      let along = (b.vx + b.vy * slope) / len
      if (into < 0) {
        if (-into > SMASH && b.r > 8) return shatter(b)
        if (-into > 130) {
          b.squash = Math.min(0.2, -into / 2400)
          puff(b.x, b.y + b.r * 0.8, Math.min(10, Math.floor(-into / 60)), 70)
        }
        into = -into > 130 ? -into * 0.2 : 0
      }
      // snow is grippy: balls coast a little, then stay put instead of creeping down gentle bumps
      along = Math.sign(along) * Math.max(0, Math.abs(along) * Math.exp(-2.2 * DT) - 270 * DT)
      b.vx = into * nx + along / len
      b.vy = into * ny + (along * slope) / len
      b.y = floor
      if (Math.abs(b.vx) > 140 && Math.random() < 0.1) puff(b.x - Math.sign(b.vx) * b.r * 0.7, floor + b.r * 0.7, 1, 50)
      // a ball rolling on its own collects snow too, in proportion to distance covered
      if (Math.abs(b.vx) > 20) gather(b, Math.min(0.6, (Math.abs(b.vx) * DT) / (b.r * 0.4)))
    }

    // a stacked ball is held on its support by a damped spring, so it wobbles as it settles
    const perch = (b: Ball, o: Ball) => {
      if (o === held || !balls.includes(o) || Math.abs(o.x - b.x) > o.r + 6) { b.on = null; return }
      b.age += DT
      b.vx += ((o.x + b.lean - b.x) * 500 - (b.vx - o.vx) * 26) * DT
      b.vy += ((o.y - (o.r + b.r) * 0.8 - b.y) * 500 - (b.vy - o.vy) * 26) * DT
      b.x += b.vx * DT
      b.y += b.vy * DT
    }

    const collide = () => {
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], c = balls[j]
          if (a === held || c === held || a.fuse >= 0 || c.fuse >= 0) continue
          const gap = (a.r + c.r) * 0.95
          const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy
          if (d2 >= gap * gap) continue
          const fa = foot(a), fc = foot(c)
          if (fa === fc) continue

          const d = Math.sqrt(d2) || 1
          const nx = d2 ? dx / d : 1, ny = dy / d
          const rvx = c.vx - a.vx, rvy = c.vy - a.vy
          if (rvx * nx + rvy * ny < 0) {
            const ta = stacked(a), tc = stacked(c), speed = Math.hypot(rvx, rvy)
            if ((ta || tc) && (Math.abs(rvx) > SIDE_HIT || Math.abs(rvy) > DROP_HIT)) {
              const av = [a.vx, a.vy], cv = [c.vx, c.vy]
              if (ta) collapse(a, cv[0], cv[1])
              else if (speed > DROP_HIT) burst(a, av[0], av[1])
              if (tc) collapse(c, av[0], av[1])
              else if (speed > DROP_HIT) burst(c, cv[0], cv[1])
              continue
            }
            if (speed > SMASH) { burst(a, c.vx, c.vy); burst(c, a.vx, a.vy); continue }
          }

          const up = a.y < c.y ? a : c, low = up === a ? c : a
          if (!up.on && !above(up) && !above(low) && up.vy - low.vy > -5
            && low.y - up.y > gap * 0.5 && Math.abs(up.x - low.x) < low.r * 0.8) {
            land(up, low)
            continue
          }

          // otherwise they bump and roll apart, heavier stacks moving less
          const ia = 1 / weight(fa), ic = 1 / weight(fc)
          const closing = (fc.vx - fa.vx) * nx + (fc.vy - fa.vy) * ny
          if (closing < 0) {
            const k = (-1.25 * closing) / (ia + ic)
            fa.vx -= k * ia * nx; fa.vy -= k * ia * ny
            fc.vx += k * ic * nx; fc.vy += k * ic * ny
          }
          const push = ((gap - d) * 0.6) / (ia + ic)
          fa.x -= push * ia * nx; fa.y -= push * ia * ny
          fc.x += push * ic * nx; fc.y += push * ic * ny
        }
      }
    }

    const step = () => {
      clock += DT
      ticks++
      // fresh snow refills bare patches but never buries the composer
      if (ticks % 24 === 0) mound(Math.random() * snow.length, 2 + Math.random() * 3, 0.7, REST + Math.random() * 2)
      if (ticks % 3 === 0) relax()

      // bottom balls first, so a stack follows its support in the same tick
      for (const b of [...balls].sort((a, c) => level(a) - level(c))) {
        if (!balls.includes(b)) continue
        if (b.fuse >= 0 && (b.fuse -= DT) < 0) { shatter(b); continue }
        b.squash *= 1 - 9 * DT
        b.px = b.x
        b.py = b.y
        if (b === held) continue
        if (b.on) perch(b, b.on)
        else roll(b)
      }
      collide()
      for (const b of balls) if (b.y > TOP + 90) remove(b)

      for (const b of balls) {
        const yaw = pointer ? clamp(Math.atan2(pointer.x - b.x, 130), -0.7, 0.7) : 0
        const pitch = pointer ? clamp(Math.atan2(b.y - pointer.y, 160), -0.3, 0.35) : 0
        b.yaw += (yaw - b.yaw) * DT * 9
        b.pitch += (pitch - b.pitch) * DT * 9
        if (!b.on || above(b)) continue
        if (b.wave >= 0) {
          b.wave += DT
          if (b.wave > WAVE) { b.wave = -1; b.nextWave = b.age + 5 + Math.random() * 4 }
        } else if (b.age >= b.nextWave && !calm.matches && mode() !== 'reduced') startWave(b)
      }

      for (const p of bits) {
        const dust = p.kind === 'dust'
        p.px = p.x
        p.py = p.y
        p.vy += (dust ? 420 : 1100) * DT
        if (dust) { p.vx *= 1 - 2.5 * DT; p.vy *= 1 - 2.5 * DT }
        if (p.kind !== 'lump') p.life -= DT
        p.x += p.vx * DT
        p.y += p.vy * DT
        p.angle += p.turn * DT
      }
      bits = bits.filter((p) => {
        if (p.life <= 0 || p.y >= TOP + BELOW) return false
        if (p.vy <= 0 || p.x < 0 || p.x > width) return true
        const ground = surface(p.x)
        if (p.kind !== 'lump' && p.kind !== 'dust') {
          // eyes, twigs and scarf come to rest on the snow, then fade
          if (p.y >= ground - 2) { p.y = ground - 2; p.vx = p.vy = p.turn = 0 }
          return true
        }
        if (p.y + p.r * 0.5 < ground) return true
        if (p.kind === 'dust') return false
        // big lumps hop once before settling into the heap
        if (!p.hopped && p.vy > 170 && p.r > 2.8) {
          p.hopped = true
          p.y = ground - p.r * 0.5 - 0.1
          p.vy *= -0.2
          p.vx *= 0.6
          return true
        }
        // a tall heap sheds new snow down its sides instead of flattening at the limit
        let at = p.x / STEP
        for (let n = 0; n < 6 && column(Math.round(at)) > MAX_SNOW * 0.7; n++) at += p.vx < 0 ? -4 : 4
        mound(at, 3.5, (p.give * 2) / 3.5)
        return false
      })
    }

    /* ───────────── drawing ───────────── */

    let white = '', shade = '', edge = '', twig = ''
    let night: boolean | null = null, snowFill: CanvasGradient | null = null
    const theme = () => {
      const dark = document.documentElement.classList.contains('dark')
      if (dark === night) return
      night = dark
      white = dark ? '#e9edf3' : '#ffffff'
      shade = dark ? '#cfd6e4' : '#dde6f6'
      edge = dark ? '' : 'rgba(60,100,170,.3)'
      twig = dark ? '#8a6a55' : '#4f3d34'
      snowFill = ctx.createLinearGradient(0, TOP - 16, 0, TOP + 5)
      snowFill.addColorStop(0, white)
      snowFill.addColorStop(1, shade)
    }

    const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2)
      ctx.fill()
    }
    const line = (x1: number, y1: number, x2: number, y2: number, w: number) => {
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }

    const drawSnow = () => {
      const ys = snow.map((_, i) => surface(i * STEP))
      const crest = new Path2D()
      crest.moveTo(0, TOP + corner(0))
      for (let i = 0; i < ys.length - 1; i++) crest.quadraticCurveTo(i * STEP, ys[i], (i + 0.5) * STEP, (ys[i] + ys[i + 1]) / 2)
      crest.lineTo(width, TOP + corner(width))
      const body = new Path2D(crest)
      for (let x = width; x >= 0; x -= STEP) body.lineTo(x, TOP + corner(x) + 3)
      ctx.fillStyle = snowFill!
      ctx.fill(body)
      if (!edge) return
      ctx.strokeStyle = edge
      ctx.lineWidth = 1
      ctx.stroke(crest)
    }

    const drawBit = (p: Bit) => {
      const { kind, x, y, r } = p
      ctx.globalAlpha = kind === 'lump' ? 1 : clamp(p.life * 2.5, 0, 1)
      if (kind === 'dust') oval(x, y, r, r, white)
      else if (kind === 'coal') oval(x, y, r, r, '#30343c')
      else if (kind === 'lump') {
        ctx.fillStyle = p.seed > 6 ? shade : white
        ctx.beginPath()
        for (let i = 0; i < 7; i++) {
          const a = p.angle + (i / 7) * Math.PI * 2, d = r * (1 + 0.28 * Math.sin(i * 2.7 + p.seed))
          ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
        }
        ctx.closePath()
        ctx.fill()
        if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke() }
      } else {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(p.angle)
        if (kind === 'carrot') {
          ctx.fillStyle = '#e8804d'
          ctx.beginPath()
          ctx.moveTo(0, -r * 0.16)
          ctx.lineTo(r * 0.8, 0)
          ctx.lineTo(0, r * 0.16)
          ctx.fill()
        } else if (kind === 'scarf') {
          ctx.fillStyle = '#c55f49'
          ctx.fillRect(r * 0.2, 0, r * 0.36, r * 0.9)
          ctx.fillStyle = '#dc7459'
          ctx.fillRect(-r * 0.7, -r * 0.17, r * 1.4, r * 0.34)
        } else {
          const w = Math.max(1.8, r * 0.13)
          ctx.strokeStyle = twig
          line(-r * 0.48, 0, r * 0.48, 0, w)
          line(r * 0.17, 0, r * 0.4, -r * 0.3, w * 0.65)
          line(r * 0.23, 0, r * 0.5, r * 0.22, w * 0.65)
        }
        ctx.restore()
      }
      ctx.globalAlpha = 1
    }

    const drawBall = (b: Ball) => {
      ctx.save()
      ctx.translate(b.x, b.y + b.r * b.squash)
      ctx.scale(1 + b.squash, 1 - b.squash)
      const fill = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.4, b.r * 0.2, 0, 0, b.r * 1.15)
      fill.addColorStop(0, white)
      fill.addColorStop(0.62, white)
      fill.addColorStop(1, shade)
      ctx.fillStyle = fill
      ctx.beginPath()
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2, t = a - b.spin
        const r = b.r * (1 + 0.022 * Math.sin(t * 3 + b.seed) + 0.013 * Math.sin(t * 5 + b.seed * 2.3))
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.97)
      }
      ctx.closePath()
      ctx.fill()
      if (edge) {
        ctx.strokeStyle = edge
        ctx.lineWidth = 1
        ctx.stroke()
      }
      ctx.restore()
    }

    // twig arm with a three-finger hand; `lift` 0..1 raises it to wave
    const drawArm = (n: Ball, side: number, grow: number, lift: number, swing: number) => {
      const len = n.r * 0.95 * grow
      ctx.save()
      ctx.translate(n.x + side * n.r * 0.86, n.y - n.r * 0.06)
      ctx.scale(side, 1)
      ctx.rotate(-0.42 - 0.62 * lift + swing)
      ctx.strokeStyle = twig
      line(0, 0, len, 0, Math.max(1.8, n.r * 0.13))
      const w = Math.max(1.3, n.r * 0.085)
      line(len * 0.66, 0, len * 0.9, -n.r * 0.3 * grow, w)
      line(len * 0.72, 0, len * 1.02, n.r * 0.22 * grow, w)
      line(len, 0, len * 1.2, -n.r * 0.06 * grow, w)
      ctx.restore()
    }

    const drawScarf = (top: Ball) => {
      const alpha = ease((top.age - 0.55) / 0.35)
      if (!alpha) return
      const { x, r } = top, y = top.y + r * 0.8
      const band = (color: string, dy: number) => {
        ctx.strokeStyle = color
        ctx.lineWidth = r * 0.34
        ctx.beginPath()
        ctx.moveTo(x - r * 0.74, y - r * 0.1 + dy)
        ctx.quadraticCurveTo(x, y + r * 0.26 + dy, x + r * 0.74, y - r * 0.1 + dy)
        ctx.stroke()
      }
      ctx.globalAlpha = alpha
      ctx.save()
      ctx.translate(x + r * 0.36, y + r * 0.08)
      ctx.rotate(Math.sin(clock * 1.7 + top.seed) * 0.05 + (top.wave >= 0 ? Math.sin(top.wave * 15) * 0.07 : 0) - 0.08)
      ctx.fillStyle = '#c55f49'
      ctx.fillRect(-r * 0.17, 0, r * 0.36, r * 1.15)
      ctx.restore()
      band('#b9533f', r * 0.05)
      band('#dc7459', 0)
      ctx.globalAlpha = 1
    }

    // the head is treated as a sphere, so eyes and nose turn towards the pointer
    const drawFace = (top: Ball) => {
      const t = ease((top.age - 0.35) / 0.25)
      if (!t) return
      const r = top.r * (1 + Math.sin(t * Math.PI) * 0.12)
      const on = (az: number, el: number, out = 1) => ({
        x: top.x + Math.sin(az + top.yaw) * Math.cos(el + top.pitch) * r * out,
        y: top.y - Math.sin(el + top.pitch) * r * out,
      })
      const open = (clock + top.seed) % 4.2 < 0.13 ? 0.15 : 1
      for (const s of [-1, 1]) {
        const eye = on(s * 0.4, 0.22)
        oval(eye.x, eye.y, r * 0.11 * t * Math.max(0.35, Math.cos(s * 0.4 + top.yaw)), r * 0.12 * t * open, '#30343c')
      }
      const base = on(0, -0.08), tip = on(0, -0.08, 1 + 0.8 * t)
      tip.y += r * 0.14
      const dx = tip.x - base.x, dy = tip.y - base.y, len = Math.hypot(dx, dy) || 1, half = r * 0.16 * t
      const nx = (-dy / len) * half, ny = (dx / len) * half
      ctx.fillStyle = '#e8804d'
      ctx.beginPath()
      ctx.moveTo(base.x + nx, base.y + ny)
      ctx.lineTo(tip.x, tip.y)
      ctx.lineTo(base.x - nx, base.y - ny)
      ctx.fill()
      oval(base.x, base.y, half, half, '#e8804d')
    }

    const draw = () => {
      if (!width) return
      theme()

      ctx.clearRect(-PAD, 0, width + PAD * 2, TOP + BELOW)
      ctx.lineCap = 'round'
      drawSnow()

      for (const base of balls) {
        if (base.on) continue
        const stack = [base]
        for (let next = above(base); next; next = above(next)) stack.push(next)
        stack.forEach((b, i) => {
          // soft contact shadow where one ball sits on another
          if (i) oval(b.x, b.y + b.r * 0.84, b.r * 0.8, b.r * 0.27, 'rgba(60,75,110,.17)')
          drawBall(b)
        })
        if (stack.length < 2) continue

        const top = stack[stack.length - 1], neck = stack[stack.length - 2]
        const grow = ease((top.age - 0.7) / 0.3)
        const w = top.wave
        const lift = w < 0 ? 0 : ease(w / 0.3) * ease((WAVE - w) / 0.35)
        if (stack.length > 2) drawScarf(top)
        for (const s of [-1, 1]) {
          const waving = s === top.side ? lift : 0
          if (grow) drawArm(neck, s, grow, waving, Math.sin(w * Math.PI * 5) * 0.34 * waving)
        }
        drawFace(top)
      }
      bits.forEach(drawBit)
    }

    /* ───────────── pointer ───────────── */

    const setCursor = (value: string) => {
      if (value === cursor) return
      cursor = document.body.style.cursor = value
    }
    const local = (e: PointerEvent) => {
      const r = box.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top + TOP }
    }
    const ballAt = (x: number, y: number) => [...balls].reverse().find((b) => b.fuse < 0 && Math.hypot(b.x - x, b.y - y) < b.r + 6)
    const onSnow = (x: number, y: number) =>
      x >= 0 && x <= width && y > surface(x) - 9 && y < TOP + corner(x) + 4 && depth(x) > FILM + 1.5
    const blocked = (t: EventTarget | null) =>
      !(t instanceof Element) || !area.contains(t) || !!t.closest('button,a,input,textarea,select,label,[role="button"]')

    const grab = (b: Ball) => {
      held = b
      press = null
      topple(b)
      b.on = null
      b.vx = b.vy = b.age = 0
      b.wave = -1
      balls = [...balls.filter((t) => t !== b), b]
      setCursor('grabbing')
      document.body.style.userSelect = 'none'
    }

    const drag = (b: Ball, x: number, y: number) => {
      // walk there in small hops so a fast swipe still collects snow along the way
      const hops = Math.max(1, Math.ceil(Math.abs(x - b.x) / b.r))
      const fromX = b.x, fromY = b.y
      for (let i = 1; i <= hops; i++) {
        const nextX = fromX + ((x - fromX) * i) / hops
        const nextY = fromY + ((y - fromY) * i) / hops
        const inside = nextX >= 0 && nextX <= width
        const moved = Math.abs(nextX - b.x)
        b.spin += (nextX - b.x) / b.r
        b.x = nextX
        // pushing down keeps the ball rolling along the top of the snow
        b.y = Math.min(nextY, inside ? floorAt(nextX, b.r) : TOP + BELOW)
        if (inside && b.y + b.r >= surface(nextX) - 3) gather(b, Math.min(0.6, moved / (b.r * 0.4)))
      }
    }

    const strike = (h: Ball, fromX: number, fromY: number, now: number) => {
      const a = trail.find((p) => now - p.t < 70), z = trail[trail.length - 1]
      if (!a || a === z) return
      const span = Math.max(16, z.t - a.t) / 1000, vx = (z.x - a.x) / span, vy = (z.y - a.y) / span
      if (Math.abs(vx) < SWIPE && vy < DROP_HIT) return
      const dx = h.x - fromX, dy = h.y - fromY
      for (const t of balls) {
        if (t === h || t.fuse >= 0 || !stacked(t) || (t.x - fromX) * vx + (t.y - fromY) * vy <= 0) continue
        // check the whole path, so a fast swipe cannot skip past
        const k = clamp(((t.x - fromX) * dx + (t.y - fromY) * dy) / (dx * dx + dy * dy || 1), 0, 1)
        if (Math.hypot(fromX + dx * k - t.x, fromY + dy * k - t.y) < (t.r + h.r) * 0.95) collapse(t, vx, vy)
      }
    }

    const release = (now: number, throwIt: boolean) => {
      const b = held
      if (!b) return
      held = null
      document.body.style.userSelect = ''
      setCursor('')
      // throw speed comes from the last moments of the drag
      const recent = trail.filter((p) => now - p.t < 90)
      b.vx = b.vy = 0
      if (throwIt && recent.length > 1) {
        const a = recent[0], z = recent[recent.length - 1], span = Math.max(16, z.t - a.t) / 1000
        b.vx = clamp((z.x - a.x) / span, -MAX_THROW, MAX_THROW)
        b.vy = clamp((z.y - a.y) / span, -MAX_THROW, MAX_THROW)
      }
      if (Math.hypot(b.vx, b.vy) > 260) return
      // set down gently over another ball: stack it straight away
      const o = balls.find((t) => t !== b && !above(t) && t.fuse < 0 && Math.abs(t.x - b.x) < t.r * 0.95
        && b.y < t.y - t.r * 0.3 && t.y - b.y < (t.r + b.r) * 1.3)
      if (o) land(b, o)
    }

    const down = (e: PointerEvent) => {
      if (!activeRef.current || mode() === 'off' || e.button !== 0 || !e.isPrimary || blocked(e.target)) return
      const { x, y } = local(e)
      pointer = { x, y }
      trail = [{ x, y, t: e.timeStamp }]
      const hit = ballAt(x, y)
      if (hit) press = { ball: hit, x, y }
      else if (onSnow(x, y) && balls.length < MAX_BALLS) {
        const b = makeBall(x, surface(x) - 5)
        balls.push(b)
        gather(b)
        grab(b)
        puff(x, surface(x), 5, 80)
      } else return
      e.preventDefault()
    }

    const move = (e: PointerEvent) => {
      if (!activeRef.current || mode() === 'off' || !e.isPrimary) return
      if (held && e.pointerType === 'mouse' && !e.buttons) return up(e)
      const { x, y } = local(e)
      pointer = { x, y }
      stirred = performance.now()
      trail.push({ x, y, t: e.timeStamp })
      if (trail.length > 30) trail.shift()
      // a small wiggle is still a tap; only a real drag picks the ball up
      if (press && (press.ball.fuse >= 0 || !balls.includes(press.ball))) press = null
      if (press && Math.hypot(x - press.x, y - press.y) > 4) grab(press.ball)
      if (held) {
        const fromX = held.x, fromY = held.y
        drag(held, x, y)
        return strike(held, fromX, fromY, e.timeStamp)
      }

      const free = !blocked(e.target)
      const hit = free ? ballAt(x, y) : undefined
      setCursor(hit || (free && onSnow(x, y)) ? 'grab' : '')
      const top = hit ? head(hit) : null
      if (top && top !== hovered && top.on && top.age > 1.2) startWave(top)
      hovered = top
    }

    const up = (e: PointerEvent) => {
      if (!e.isPrimary) return
      if (press) {
        const top = head(press.ball)
        press = null
        // tapping a snowman: it waves and does a little hop
        if (top.on) {
          startWave(top)
          foot(top).vy = -230
        }
      }
      release(e.timeStamp, true)
    }
    const cancel = (e: PointerEvent) => { if (!e.isPrimary) return; press = null; release(e.timeStamp, false) }
    const touch = (e: TouchEvent) => { if (held || press) e.preventDefault() }

    /* ───────────── loop, sizing, lifecycle ───────────── */

    const busy = (now: number) => held || bits.length || now - stirred < 600
      || balls.some((b) => Math.abs(b.vx) + Math.abs(b.vy) > 3 || b.wave >= 0 || b.fuse >= 0 || b.squash > 0.005 || (b.on && b.age < 1.3))

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      lag += clamp((now - last) / 1000, 0, 0.05)
      last = now
      if (mode() === 'off') { lag = 0; return }
      // fixed time step: same physics on 60 Hz and 144 Hz screens
      for (; lag >= DT; lag -= DT) step()
      // nothing moving? redraw at a lazy 20 fps to save battery
      if (!busy(now) && now - drawn < 50) return
      drawn = now
      // blend the last two ticks so 90/144 Hz screens don't judder
      const moving = [...balls.filter((b) => b !== held), ...bits]
      const real = moving.map((m) => [m, m.x, m.y] as const)
      const t = lag / DT
      for (const m of moving) {
        m.x = m.px + (m.x - m.px) * t
        m.y = m.py + (m.y - m.py) * t
      }
      draw()
      for (const [m, x, y] of real) { m.x = x; m.y = y }
    }

    sync.current = () => {
      cancelAnimationFrame(raf)
      if (activeRef.current) {
        last = performance.now()
        lag = 0
        raf = requestAnimationFrame(frame)
      } else {
        press = null
        release(performance.now(), false)
        setCursor('')
      }
    }

    const resize = () => {
      const w = box.offsetWidth, dpr = Math.min(2, window.devicePixelRatio || 1)
      if (!w) return
      radius = parseFloat(getComputedStyle(box.firstElementChild ?? box).borderTopLeftRadius) || 24
      if (w === width && dpr === ratio) return
      ratio = dpr
      el.width = Math.round((w + PAD * 2) * dpr)
      el.height = Math.round((TOP + BELOW) * dpr)
      el.style.width = `${w + PAD * 2}px`
      el.style.height = `${TOP + BELOW}px`
      ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, 0)

      const from: Scene | null = width ? { width, snow, balls } : saved
      const count = Math.floor(w / STEP) + 1
      width = w
      if (from) {
        const scale = w / from.width
        snow = Array.from({ length: count }, (_, i) =>
          from.snow[Math.round((i / (count - 1 || 1)) * (from.snow.length - 1))] ?? REST)
        balls = from.balls
        for (const b of balls) { b.x *= scale; b.px = b.x; b.py = b.y }
      } else {
        snow = Array(count).fill(REST - 1.5)
        for (let i = 0; i < w / 30; i++) mound(Math.random() * count, 3 + Math.random() * 8, 0.8 + Math.random() * 2.4)
      }
      draw()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(box)
    resize()
    sync.current()

    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('touchmove', touch, { passive: false })

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      release(performance.now(), false)
      setCursor('')
      sync.current = () => {}
      if (width) saved = { width, snow, balls }
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', touch)
    }
  }, [])

  return (
    <div ref={wrap} className="relative">
      {/* keep the composer first: its corner radius shapes the snow */}
      {children}
      <canvas ref={canvas} aria-hidden="true" className="omen-snow pointer-events-none absolute z-10 max-w-none transition-opacity duration-500"
        style={{ left: -PAD, top: -TOP, opacity: active ? 1 : 0 }} />
      <style>{CSS}</style>
    </div>
  )
}

/** Light falling flakes. Place inside a `relative` parent. Pure CSS, so it costs almost nothing. */
export function Snowfall({ active = true }: { active?: boolean }) {
  return (
    <div aria-hidden="true" className="omen-snow omen-flakes pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500 motion-reduce:hidden"
      style={{ opacity: active ? 1 : 0 }}>
      <style>{CSS}</style>
      {Array.from({ length: 70 }, (_, i) => (
        <span key={i} className="absolute top-0 bg-slate-400/60 dark:bg-white/50"
          style={{
            left: `${(i * 37 + (i % 7) * 1.3) % 100}%`,
            width: 2 + (i % 3),
            height: 2 + ((i * 2) % 3),
            borderRadius: i % 2 ? '40% 60% 55% 45%' : '55% 45% 40% 60%',
            animation: `omen-fall ${11 + (i % 7) * 2.3}s linear ${-((i * 13) % 27)}s infinite`,
            animationPlayState: active ? 'running' : 'paused',
          }} />
      ))}
    </div>
  )
}
