'use client'

import { AlertTriangle, Cpu, RefreshCw, Zap } from 'lucide-react'
import { detector, useDetectorStatus } from '@/lib/detector/client'
import { DETECTRA_MODEL } from '@/lib/detector/config'
import { formatBytes } from '@/lib/files'

/** Compact model lifecycle line: download progress, verify, init, ready, error + retry. */
export function DetectorStatusLine() {
  const status = useDetectorStatus()

  if (status.phase === 'error') {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
        <AlertTriangle className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1">{status.error ?? 'The detector could not load.'}</span>
        <button type="button" onClick={() => void detector.prepare()} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium underline underline-offset-2 hover:bg-destructive/10">
          <RefreshCw className="size-3" /> Retry
        </button>
      </div>
    )
  }

  if (status.phase === 'ready') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {status.backend === 'webgpu' ? <Zap className="size-3.5 text-primary" /> : <Cpu className="size-3.5 text-primary" />}
        {DETECTRA_MODEL.name} ready · {status.backend === 'webgpu' ? 'WebGPU' : 'WASM'} · runs on this device
      </p>
    )
  }

  if (status.phase === 'idle') {
    return <p className="text-xs text-muted-foreground">Preparing detector…</p>
  }

  const pct = Math.round(status.progress * 100)
  const label =
    status.phase === 'downloading'
      ? `Downloading ${DETECTRA_MODEL.name} — ${formatBytes(status.loadedBytes)} of ${formatBytes(status.totalBytes || DETECTRA_MODEL.bytes)} (one time)`
      : status.phase === 'verifying'
        ? status.fromCache ? 'Verifying cached model…' : 'Verifying SHA-256 checksum…'
        : 'Starting inference engine…'

  return (
    <div className="flex flex-col gap-1" aria-live="polite">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div
        role="progressbar"
        aria-label="Detector model download"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={status.phase === 'downloading' ? pct : undefined}
        className="h-1 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={status.phase === 'downloading' ? 'h-full rounded-full bg-primary transition-[width] duration-200' : 'detector-indeterminate h-full w-1/3 rounded-full bg-primary'}
          style={status.phase === 'downloading' ? { width: `${pct}%` } : undefined}
        />
      </div>
    </div>
  )
}
