'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { createSession, fetchStatus } from '@/lib/gateway-client'

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void; theme?: string; appearance?: string }) => string }
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

/** Renders an invisible-ish Turnstile challenge only when the gateway requires one. */
export function TurnstileGate() {
  const { data } = useSWR('gateway-status', fetchStatus, { revalidateOnFocus: false })
  const [loaded, setLoaded] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const rendered = useRef(false)
  const required = Boolean(data?.turnstileRequired && SITE_KEY)

  useEffect(() => {
    if (!required || !loaded || !ref.current || rendered.current || !window.turnstile) return
    rendered.current = true
    window.turnstile.render(ref.current, {
      sitekey: SITE_KEY!,
      theme: 'auto',
      appearance: 'interaction-only',
      callback: (token) => {
        createSession(token).catch(() => {})
      },
    })
  }, [required, loaded])

  if (!required) return null
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onLoad={() => setLoaded(true)} />
      <div ref={ref} className="fixed right-4 bottom-24 z-50" />
    </>
  )
}
