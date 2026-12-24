'use client'

import { useEffect, useRef } from 'react'

const TOP = 240, PAD = 60, STEP = 4, FILM = 2.5, MAX_SNOW = 30, MAX_R = 34, MAX_BALLS = 21
type Ball = { x: number; y: number; r: number; vx: number; vy: number; on: Ball | null; spin: number; seed: number; age: number; yaw?: number; pitch?: number }

/** Wrap the composer: snow settles on its top edge; drag through it to roll snowballs and build snowmen. */
export function SnowPile({ children }: { children: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const box = wrap.current!, el = canvas.current!, ctx = el.getContext('2d')!
    const root = box.parentElement?.parentElement ?? box
    let width = 0, radius = 24, snow: number[] = [], balls: Ball[] = [], held: Ball | null = null
    let raf = 0, last = performance.now(), look: { x: number; y: number } | null = null

    let bits: { x: number; y: number; vx: number; vy: number; r: number; give: number }[] = []

    const corner = (x: number) => {
      const d = radius - Math.max(0, Math.min(x, width - x))
      return d > 0 ? radius - Math.sqrt(Math.max(0, radius * radius - d * d)) : 0
    }
    const at = (i: number) => snow[Math.max(0, Math.min(snow.length - 1, i))] ?? 0
    const depth = (x: number) => { const i = Math.round(x / STEP); return (at(i - 1) + 2 * at(i) + at(i + 1)) / 4 }
    const surface = (x: number) => TOP + corner(x) - depth(x)
    const mound = (at: number, spread: number, amount: number) => {
      for (let i = 0; i < snow.length; i++) snow[i] = Math.min(MAX_SNOW, snow[i] + amount * Math.exp(-(((i - at) / spread) ** 2)))
    }

    const resize = () => {
      const w = box.offsetWidth, dpr = window.devicePixelRatio || 1
      radius = parseFloat(getComputedStyle(box.firstElementChild!).borderTopLeftRadius) || 24
      el.width = (w + PAD * 2) * dpr
      el.height = (TOP + 40) * dpr
      el.style.width = `${w + PAD * 2}px`
      el.style.height = `${TOP + 40}px`
      ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, 0)
      if (Math.abs(w - width) < 1) return
      width = w
      snow = Array(Math.floor(w / STEP) + 1).fill(6)
      for (let i = 0; i < w / 20; i++) mound(Math.random() * snow.length, 2 + Math.random() * 7, 1.5 + Math.random() * 4)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(box)
    resize()

    const above = (b: Ball) => balls.find((t) => t.on === b)
    const foot = (b: Ball): Ball => (b.on ? foot(b.on) : b)
    const level = (b: Ball): number => (b.on ? 1 + level(b.on) : 0)

    const point = (e: PointerEvent) => {
      const r = box.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top + TOP }
    }
    const ballAt = (x: number, y: number) => [...balls].reverse().find((b) => Math.hypot(b.x - x, b.y - y) < b.r + 6)
    const onSnow = (x: number, y: number) => x >= 0 && x <= width && y > surface(x) - 8 && y < TOP + corner(x) + 3 && depth(x) > FILM + 2
    const blocked = (t: EventTarget | null) => !(t instanceof Element) || !root.contains(t) || !!t.closest('button,a,input,textarea')

    // moves loose snow under the ball into the ball
    const gather = (b: Ball) => {
      const reach = b.r * 0.8
      for (let i = Math.max(0, Math.ceil((b.x - reach) / STEP)); i <= Math.min(snow.length - 1, (b.x + reach) / STEP); i++) {
        if (b.r >= MAX_R) return
        const take = Math.max(0, snow[i] - FILM) * 0.7
        snow[i] -= take
        b.r = Math.min(MAX_R, Math.sqrt(b.r ** 2 + (take * STEP) / 2.4))
      }
    }

    // a ball too big for the one below bursts, and its chunks go back into the snow
    const shatter = (b: Ball) => {
      balls = balls.filter((t) => t !== b)
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * b.r
        bits.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: Math.cos(a) * (40 + Math.random() * 130),
          vy: Math.sin(a) * 110 - 90, r: b.r * (0.1 + Math.random() * 0.2), give: (b.r * b.r * 0.6) / 63 })
      }
    }

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || blocked(e.target)) return
      const { x, y } = point(e)
      look = { x, y }
      let ball = ballAt(x, y)
      if (!ball && onSnow(x, y) && balls.length < MAX_BALLS) {
        ball = { x, y: surface(x) - 6, r: 7, vx: 0, vy: 0, on: null, spin: 0, seed: Math.random() * 9, age: 0 }
        balls.push(ball)
        gather(ball)
      }
      if (!ball) return
      e.preventDefault()
      held = ball
      held.on = null
      held.vx = held.vy = held.age = 0
      balls = [...balls.filter((b) => b !== ball), ball]
      document.body.style.cursor = 'grabbing'
      document.body.style.userSelect = 'none'
    }
    const move = (e: PointerEvent) => {
      const { x, y } = point(e)
      look = { x, y }
      if (!held) {
        document.body.style.cursor = !blocked(e.target) && (ballAt(x, y) || onSnow(x, y)) ? 'grab' : ''
        return
      }
      // pushing downwards keeps the ball rolling along the top of the snow
      const floor = x >= 0 && x <= width ? surface(x) - held.r * 0.6 : TOP + 40
      const ny = Math.min(y, floor)
      held.vx = (x - held.x) * 14
      held.vy = (ny - held.y) * 14
      held.spin += (x - held.x) / held.r
      held.x = x
      held.y = ny
      if (x >= 0 && x <= width && ny + held.r >= surface(x) - 3) gather(held)
    }
    const up = () => {
      // letting go over a ball: a smaller one stacks, a bigger one breaks
      const b = held
      if (b && !above(b)) {
        const o = balls.find((t) => t !== b && !above(t) && Math.abs(t.x - b.x) < t.r
          && b.y < t.y + t.r * 0.3 && t.y - b.y < (t.r + b.r) * 1.2)
        if (o && b.r > o.r + 1) {
          if (b.y < o.y - o.r * 0.3 && o.y - b.y < o.r + b.r) shatter(b)
        } else if (o && level(o) < 2) { b.on = o; b.age = 0 }
      }
      held = null
      document.body.style.cursor = document.body.style.userSelect = ''
    }
    const touch = (e: TouchEvent) => { if (held) e.preventDefault() }

    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('touchmove', touch, { passive: false })

    const step = (dt: number) => {
      if (Math.random() < dt * 4) mound(Math.random() * snow.length, 1.5 + Math.random() * 3, 0.9)
      // bottom balls first, so stacks follow their support in the same frame
      for (const b of [...balls].sort((a, c) => level(a) - level(c))) {
        b.age += dt
        const turn = Math.min(1, dt * 10)
        const yaw = look ? Math.max(-0.7, Math.min(0.7, Math.atan2(look.x - b.x, 130))) : 0
        const pitch = look ? Math.max(-0.3, Math.min(0.35, Math.atan2(b.y - look.y, 160))) : 0
        b.yaw = (b.yaw ?? 0) + (yaw - (b.yaw ?? 0)) * turn
        b.pitch = (b.pitch ?? 0) + (pitch - (b.pitch ?? 0)) * turn
        if (b === held) continue
        if (b.on) {
          if (balls.includes(b.on) && b.on !== held && Math.abs(b.on.x - b.x) < b.on.r) {
            const ease = Math.min(1, dt * 18)
            b.x += (b.on.x - b.x) * ease
            b.y += (b.on.y - (b.on.r + b.r) * 0.8 - b.y) * ease
            continue
          }
          b.on = null
          b.age = 0
        }
        b.vy += 1500 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.spin += (b.vx * dt) / b.r
        if (b.x >= 0 && b.x <= width && b.y > surface(b.x) - b.r * 0.85) {
          b.y = surface(b.x) - b.r * 0.85
          b.vy = b.vy > 260 ? -b.vy * 0.18 : 0
          b.vx *= Math.max(0, 1 - dt * 7)
        }
        for (const o of balls) {
          if (o === b || o === held || foot(o) === b) continue
          const dx = b.x - o.x, dy = b.y - o.y, gap = b.r + o.r, dist = Math.hypot(dx, dy) || 1
          if (dist >= gap * 0.95) continue
          if (dy < -gap * 0.35 && Math.abs(dx) < o.r * 0.85 && b.vy >= 0 && !above(o) && !above(b)) {
            if (b.r > o.r + 1) { shatter(b); break }
            if (level(o) < 2) {
              b.on = o
              b.vx = b.vy = b.age = 0
              break
            }
          }
          // otherwise the balls bump and roll apart
          const push = (gap * 0.95 - dist) * (dx < 0 ? -1 : 1)
          if (!b.on) b.x += push * 0.5
          if (!o.on && !above(o)) { o.x -= push * 0.5; o.vx -= push * 4 }
        }
      }
      balls = balls.filter((b) => b.y < TOP + 80)
      for (const p of bits) {
        p.vy += 900 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
      }
      bits = bits.filter((p) => {
        const landed = p.vy > 0 && p.x >= 0 && p.x <= width && p.y >= surface(p.x)
        if (landed) mound(p.x / STEP, 2, p.give)
        return !landed && p.y < TOP + 40
      })
    }

    const stroke = (color: string, w: number, ...p: number[]) => {
      ctx.strokeStyle = color
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.moveTo(p[0], p[1])
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
      ctx.stroke()
    }
    const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    // matte snow: nearly flat, with a soft falloff towards the lower edge
    const drawBall = (b: Ball) => {
      const shade = ctx.createRadialGradient(b.x - b.r * 0.25, b.y - b.r * 0.35, b.r * 0.3, b.x, b.y, b.r * 1.08)
      shade.addColorStop(0, '#f3f4f5')
      shade.addColorStop(0.7, '#ebecee')
      shade.addColorStop(1, '#dadde3')
      ctx.fillStyle = shade
      ctx.beginPath()
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2, t = a - b.spin
        const r = b.r * (1 + 0.014 * Math.sin(t * 3 + b.seed) + 0.008 * Math.sin(t * 5 + b.seed * 2))
        ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.97)
      }
      ctx.fill()
    }

    const arms = ({ x, y, r }: Ball) => {
      for (const s of [-1, 1]) {
        const ex = x + s * r * 1.55, ey = y - r * 0.42
        stroke('#3b3a3d', Math.max(2, r * 0.13), x + s * r * 0.78, y - r * 0.02, ex, ey)
        const fx = x + s * r * 1.28, fy = y - r * 0.29
        stroke('#3b3a3d', Math.max(1.4, r * 0.08), fx, fy, fx + s * r * 0.04, fy - r * 0.34)
        stroke('#3b3a3d', Math.max(1.4, r * 0.08), fx, fy, fx + s * r * 0.34, fy + r * 0.04)
      }
    }
    const scarf = ({ x, y, r }: Ball) => {
      const top = y - r * 0.7
      const tail = (color: string) => {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(x + r * 0.2, top + r * 0.12)
        ctx.lineTo(x + r * 0.5, top + r * 0.1)
        ctx.lineTo(x + r * 0.6, top + r * 0.95)
        ctx.lineTo(x + r * 0.32, top + r * 0.99)
        ctx.fill()
      }
      const band = (color: string, w: number, dy: number) => {
        ctx.strokeStyle = color
        ctx.lineWidth = w
        ctx.beginPath()
        ctx.moveTo(x - r * 0.64, top + dy - r * 0.04)
        ctx.quadraticCurveTo(x, top + dy + r * 0.3, x + r * 0.64, top + dy - r * 0.04)
        ctx.stroke()
      }
      tail('#c8583f')
      band('#b94f39', r * 0.32, r * 0.04)
      band('#da6e52', r * 0.29, 0)
    }
    // the head is treated as a sphere: features are placed on it and rotate towards the pointer
    const face = (b: Ball) => {
      // pops in shortly after the head lands
      const t = Math.min(1, Math.max(0, (b.age - 0.35) / 0.25))
      if (!t) return
      const r = b.r * (1 + Math.sin(t * Math.PI) * 0.15), yaw = b.yaw ?? 0, pitch = b.pitch ?? 0
      const on = (az: number, el: number, out = 1) => ({
        x: b.x + Math.sin(az + yaw) * Math.cos(el + pitch) * r * out,
        y: b.y - Math.sin(el + pitch) * r * out,
      })
      for (const s of [-1, 1]) {
        const eye = on(s * 0.4, 0.22)
        oval(eye.x, eye.y, r * 0.11 * t * Math.max(0.35, Math.cos(s * 0.4 + yaw)), r * 0.12 * t, '#35383e')
      }
      const root = on(0, -0.1), tip = on(0, -0.1, 1 + 0.8 * t)
      tip.y += r * 0.16
      const dx = tip.x - root.x, dy = tip.y - root.y, len = Math.hypot(dx, dy) || 1, half = r * 0.16 * t
      const nx = (-dy / len) * half, ny = (dx / len) * half
      ctx.fillStyle = '#e47a4c'
      ctx.beginPath()
      ctx.moveTo(root.x + nx, root.y + ny)
      ctx.lineTo(tip.x, tip.y)
      ctx.lineTo(root.x - nx, root.y - ny)
      ctx.fill()
      oval(root.x, root.y, half, half, '#e47a4c')
    }

    const draw = () => {
      const dark = document.documentElement.classList.contains('dark')
      ctx.clearRect(-PAD, 0, width + PAD * 2, TOP + 40)
      ctx.lineCap = 'round'
      ctx.shadowColor = dark ? 'transparent' : 'rgba(40,60,110,.3)'
      ctx.shadowBlur = 6
      ctx.fillStyle = '#e9ebee'
      ctx.beginPath()
      ctx.moveTo(0, TOP + corner(0))
      for (let i = 0; i < snow.length - 1; i++) {
        const x = i * STEP, next = x + STEP
        ctx.quadraticCurveTo(x, surface(x), (x + next) / 2, (surface(x) + surface(next)) / 2)
      }
      for (let x = width; x >= 0; x -= STEP) ctx.lineTo(x, TOP + corner(x) + 3)
      ctx.fill()
      for (const p of bits) oval(p.x, p.y, p.r, p.r * 0.85, '#ebecee')
      const columns = balls.filter((b) => !b.on)
      for (const base of columns) {
        const stack = [base]
        for (let next = above(base); next; next = above(next)) stack.push(next)
        // each ball casts a soft shadow on the one below, which gives the joints depth
        if (stack.length > 1) oval(base.x, base.y + base.r * 0.84, base.r * 0.92, base.r * 0.2, '#e9ebee')
        stack.forEach((b, i) => {
          if (i) {
            ctx.shadowColor = 'rgba(55,65,90,.3)'
            ctx.shadowBlur = 8
            ctx.shadowOffsetY = 3
          }
          const lean = i && i === stack.length - 1 ? (b.yaw ?? 0) * b.r * 0.1 : 0
          b.x += lean
          drawBall(b)
          b.x -= lean
          ctx.shadowOffsetY = 0
        })
        if (stack.length < 2) continue
        ctx.shadowColor = 'transparent'
        const neck = stack[stack.length - 2]
        arms(neck)
        if (stack.length > 2) scarf(neck)
        face(stack[stack.length - 1])
        ctx.shadowColor = dark ? 'transparent' : 'rgba(40,60,110,.3)'
      }
    }

    const frame = (now: number) => {
      step(Math.max(0, Math.min(0.033, (now - last) / 1000)))
      last = now
      draw()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      up()
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('touchmove', touch)
    }
  }, [])

  return (
    <div ref={wrap} className="relative">
      {children}
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute z-10 max-w-none" style={{ left: -PAD, top: -TOP }} />
    </div>
  )
}

/** Light falling flakes behind the welcome screen. */
export function Snowfall() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden motion-reduce:hidden">
      <style>{'@keyframes omen-flake{to{transform:translate(30px,110vh)}}'}</style>
      {Array.from({ length: 90 }, (_, i) => (
        <span key={i} className="absolute -top-2 rounded-full bg-slate-400/60 dark:bg-white/60"
          style={{ left: `${(i * 37) % 100}%`, width: 2 + (i % 3), height: 2 + (i % 3), animation: `omen-flake ${9 + (i % 7) * 2}s linear ${-((i * 13) % 20)}s infinite` }} />
      ))}
    </div>
  )
}
