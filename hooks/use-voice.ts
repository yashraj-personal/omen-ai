'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

function getCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as Record<string, unknown>
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => SpeechRecognitionLike) | null
}

const subscribe = () => () => {}

export function useVoice(onTranscript: (text: string, final: boolean) => void) {
  const supported = useSyncExternalStore(subscribe, () => getCtor() !== null, () => false)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const cbRef = useRef(onTranscript)
  useEffect(() => {
    cbRef.current = onTranscript
  }, [onTranscript])

  const stop = useCallback(() => recRef.current?.stop(), [])

  const start = useCallback((lang: string) => {
    const Ctor = getCtor()
    if (!Ctor) {
      setError('Voice input is not supported in this browser. Try Chrome on Android or desktop.')
      return
    }
    setError(null)
    const rec = new Ctor()
    rec.lang = lang
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (e) => {
      let text = ''
      let final = false
      for (let i = e.resultIndex; i < e.results.length; i++) {
        text += e.results[i][0].transcript
        final = e.results[i].isFinal
      }
      cbRef.current(text, final)
    }
    rec.onerror = (e) => {
      setError(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'Microphone permission was denied. Allow mic access in your browser settings.'
          : e.error === 'no-speech'
            ? "Didn't catch that — try speaking again."
            : `Voice input error: ${e.error}`,
      )
    }
    rec.onend = () => setListening(false)
    recRef.current = rec
    rec.start()
    setListening(true)
  }, [])

  useEffect(() => () => recRef.current?.stop(), [])

  return { supported, listening, error, start, stop, clearError: () => setError(null) }
}
