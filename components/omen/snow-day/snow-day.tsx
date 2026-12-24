'use client'

import { Snowflake } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { SnowCanvas } from './snow-canvas'

interface SnowDayValue {
  active: boolean
  toggle: () => void
  /** Called as the visitor types on the home screen so typing "snow" unlocks snow day any time of year. */
  considerDraft: (text: string) => void
}

const SnowDayContext = createContext<SnowDayValue>({ active: false, toggle: () => {}, considerDraft: () => {} })

export function useSnowDay() {
  return useContext(SnowDayContext)
}

const STORAGE_KEY = 'omen-snow-day'
const SNOW_TRIGGER = /\b(?:let it snow|snow day|snowman|snow)\b|[❄☃]/i

interface StoredPreference {
  mode: 'on' | 'off'
  season: string
}

/** Holiday season runs December 1 through January 6; the id groups December with the January that follows. */
function seasonId(date: Date) {
  const month = date.getMonth()
  if (month === 11) return String(date.getFullYear())
  if (month === 0 && date.getDate() <= 6) return String(date.getFullYear() - 1)
  return 'none'
}

function readPreference(): StoredPreference | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredPreference>
    if ((parsed.mode === 'on' || parsed.mode === 'off') && typeof parsed.season === 'string') {
      return { mode: parsed.mode, season: parsed.season }
    }
  } catch {
    // Ignore malformed or unavailable storage.
  }
  return null
}

function writePreference(mode: 'on' | 'off') {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, season: seasonId(new Date()) }))
  } catch {
    // Storage can be blocked in private modes; the toggle still works for this visit.
  }
}

export function SnowDayProvider({ autoEnabled = true, children }: { autoEnabled?: boolean; children: React.ReactNode }) {
  const [active, setActive] = useState(false)
  const wasMatching = useRef(false)

  useEffect(() => {
    const stored = readPreference()
    if (stored?.mode === 'on') {
      setActive(true)
      return
    }
    const season = seasonId(new Date())
    if (stored?.mode === 'off' && stored.season === season) return
    if (season === 'none' || !autoEnabled) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setActive(true)
  }, [autoEnabled])

  const toggle = useCallback(() => {
    setActive((previous) => {
      const next = !previous
      writePreference(next ? 'on' : 'off')
      return next
    })
  }, [])

  const considerDraft = useCallback((text: string) => {
    const matching = SNOW_TRIGGER.test(text)
    const justMatched = matching && !wasMatching.current
    wasMatching.current = matching
    if (justMatched) {
      writePreference('on')
      setActive(true)
    }
  }, [])

  const value = useMemo(() => ({ active, toggle, considerDraft }), [active, toggle, considerDraft])

  return <SnowDayContext.Provider value={value}>{children}</SnowDayContext.Provider>
}

/** Renders the canvas scene only while the home screen is showing and snow day is on. */
export function SnowDayLayer({ visible }: { visible: boolean }) {
  const { active } = useSnowDay()
  if (!active || !visible) return null
  return <SnowCanvas />
}

export function SnowDayToggle() {
  const { active, toggle } = useSnowDay()
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={active}
      aria-label={active ? 'Turn off snow day' : 'Turn on snow day'}
      title={active ? 'Snow day is on' : 'Let it snow'}
      className={cn(
        'glass-control flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-accent hover:text-foreground',
        active ? 'text-primary' : 'text-muted-foreground',
      )}
    >
      <Snowflake className={cn('size-5 transition-transform duration-500', active && 'rotate-45')} />
    </button>
  )
}
