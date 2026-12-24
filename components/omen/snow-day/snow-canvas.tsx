'use client'

import { useEffect, useRef } from 'react'
import { SnowEngine } from './engine'

/** Full-viewport canvas layer running the snow day scene on top of the app. */
export function SnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new SnowEngine(canvas)
    engine.start()
    return () => engine.destroy()
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 h-full w-full" />
}
