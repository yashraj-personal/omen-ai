'use client'

import { AlertTriangle, ImageOff, Info, RefreshCw, ScanSearch, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import { motion } from 'motion/react'
import { UNCERTAINTY_NOTE, VERDICT_LABEL, explanationFor, toPercent } from '@/lib/detector/classify'
import { DETECTRA_MODEL, THRESHOLDS } from '@/lib/detector/config'
import { imagePreview } from '@/lib/detector/session-images'
import { cn } from '@/lib/utils'
import type { DetectionInfo } from '@/types/chat'
import { DetectorStatusLine } from './detector-status'

const VERDICT_STYLE = {
  ai: { icon: ShieldAlert, text: 'text-destructive', bar: 'bg-destructive' },
  real: { icon: ShieldCheck, text: 'text-[color:var(--success,oklch(0.72_0.17_150))]', bar: 'bg-[color:var(--success,oklch(0.72_0.17_150))]' },
  inconclusive: { icon: ShieldQuestion, text: 'text-amber-500', bar: 'bg-amber-500' },
} as const

function Preview({ messageId, name }: { messageId: string; name: string }) {
  const url = imagePreview(messageId)
  if (!url) {
    return (
      <div className="flex h-32 w-full flex-col items-center justify-center gap-1 rounded-xl bg-muted/60 text-xs text-muted-foreground sm:size-36">
        <ImageOff className="size-5" />
        <span className="px-2 text-center">Preview not kept — images are never stored</span>
      </div>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element -- in-memory object URL
  return <img src={url} alt={`Analyzed image: ${name}`} className="h-44 w-full rounded-xl object-cover sm:size-36 sm:shrink-0" />
}

function ScoreMeter({ score, bar }: { score: number; bar: string }) {
  const pct = toPercent(score)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-muted-foreground">AI likelihood score</span>
        <span className="font-mono text-lg font-semibold tabular-nums">
          {pct}
          <span className="text-xs text-muted-foreground">/100</span>
        </span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="AI likelihood score">
        <motion.div
          data-omen-motion
          className={cn('h-full rounded-full', bar)}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
        {[THRESHOLDS.real, THRESHOLDS.ai].map((t) => (
          <span key={t} aria-hidden="true" className="absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-foreground/40" style={{ left: `${t * 100}%` }} />
        ))}
      </div>
      <div className="flex justify-between text-[10px] tracking-wide text-muted-foreground" aria-hidden="true">
        <span>REAL</span>
        <span>INCONCLUSIVE</span>
        <span>AI</span>
      </div>
    </div>
  )
}

export function DetectionCard({ messageId, detection, onRetry, disabled }: { messageId: string; detection: DetectionInfo; onRetry: () => void; disabled: boolean }) {
  const { result } = detection
  const style = result ? VERDICT_STYLE[result.verdict] : null
  const Icon = style?.icon ?? ScanSearch

  return (
    <div className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.18em] text-primary">
          <ScanSearch className="size-3.5" /> OMEN VISION
        </p>
        <p className="text-[11px] tracking-wider text-muted-foreground">
          {detection.status === 'analyzing' ? 'ANALYZING…' : detection.status === 'error' ? 'ANALYSIS FAILED' : 'IMAGE ANALYSIS COMPLETE'}
        </p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative overflow-hidden rounded-xl">
          <Preview messageId={messageId} name={detection.imageName} />
          {detection.status === 'analyzing' && <span aria-hidden="true" className="detector-scan pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-primary/40 to-transparent" />}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {detection.status === 'analyzing' && (
            <div className="flex flex-col gap-2" aria-live="polite">
              <p className="text-sm">Analyzing <span className="font-medium">{detection.imageName}</span> on this device…</p>
              <DetectorStatusLine />
            </div>
          )}

          {detection.status === 'error' && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="flex-1">
                <p>{detection.error}</p>
                <button type="button" onClick={onRetry} disabled={disabled} className="mt-1 inline-flex items-center gap-1 font-medium underline underline-offset-2 disabled:opacity-50">
                  <RefreshCw className="size-3" /> Try again
                </button>
              </div>
            </div>
          )}

          {result && style && (
            <motion.div data-omen-motion initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="flex flex-col gap-3">
              <p className={cn('flex items-center gap-2 text-base font-semibold tracking-wide', style.text)}>
                <Icon className="size-5" />
                <span><span className="text-muted-foreground">RESULT:</span> {VERDICT_LABEL[result.verdict]}</span>
              </p>
              <ScoreMeter score={result.score} bar={style.bar} />
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Detection engine</dt>
                <dd className="truncate text-right">{DETECTRA_MODEL.name}</dd>
                <dt className="text-muted-foreground">Runtime</dt>
                <dd className="text-right">{result.backend === 'webgpu' ? 'WebGPU' : 'WASM'} · on-device</dd>
                <dt className="text-muted-foreground">Analysis time</dt>
                <dd className="text-right tabular-nums">{(result.durationMs / 1000).toFixed(2)}s</dd>
                <dt className="text-muted-foreground">Image</dt>
                <dd className="text-right tabular-nums">{result.image.width}×{result.image.height}</dd>
              </dl>
            </motion.div>
          )}
        </div>
      </div>

      {result && (
        <>
          <p className="text-sm leading-relaxed">{explanationFor(result)}</p>
          {result.signals.length > 0 && (
            <ul className="flex flex-col gap-1">
              {result.signals.map((s) => (
                <li key={s.id} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <Info className={cn('mt-0.5 size-3.5 shrink-0', s.kind === 'ai' && 'text-amber-500', s.kind === 'real' && 'text-primary')} />
                  <span><span className="text-foreground">{s.label}</span>{s.detail ? ` — ${s.detail}` : ''} <span className="opacity-70">(metadata, not conclusive)</span></span>
                </li>
              ))}
            </ul>
          )}
          <p className="flex items-start gap-1.5 rounded-lg bg-muted/50 px-2.5 py-2 text-xs text-muted-foreground">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {UNCERTAINTY_NOTE}
          </p>
        </>
      )}
    </div>
  )
}
