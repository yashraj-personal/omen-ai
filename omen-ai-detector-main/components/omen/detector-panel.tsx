'use client'

import { ImageUp, ScanSearch, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useDetectorStatus } from '@/lib/detector/client'
import { formatBytes } from '@/lib/files'
import { DetectorStatusLine } from './detector-status'

export interface StagedImage {
  file: File
  url: string
}

export function DetectorPanel({
  staged,
  busy,
  onPick,
  onRemove,
  onAnalyze,
}: {
  staged: StagedImage | null
  busy: boolean
  onPick: () => void
  onRemove: () => void
  onAnalyze: () => void
}) {
  const status = useDetectorStatus()
  const loading = status.phase !== 'ready' && status.phase !== 'error' && status.phase !== 'idle'

  return (
    <motion.section
      data-omen-motion
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      aria-label="AI DETECTOR"
      className="overflow-hidden px-1 pt-1 pb-2"
    >
      <div className="glass-subtle flex flex-col gap-3 rounded-2xl p-2.5 sm:flex-row sm:items-center">
        {staged ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
          <img src={staged.url} alt={`Selected image: ${staged.file.name}`} className="h-28 w-full rounded-xl object-cover sm:size-20 sm:shrink-0" />
        ) : (
          <button type="button" onClick={onPick} className="flex h-20 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground sm:size-20 sm:flex-col sm:gap-1 sm:text-xs">
            <ImageUp className="size-5" /> Choose image
          </button>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-primary">
                <ScanSearch className="size-3.5" /> AI DETECTOR
              </p>
              <p className="truncate text-sm font-medium">{staged ? staged.file.name : 'JPG, PNG or WEBP · up to 25 MB'}</p>
              {staged && <p className="text-xs text-muted-foreground">{formatBytes(staged.file.size)} · analyzed locally, never uploaded</p>}
            </div>
            <button type="button" onClick={onRemove} aria-label={staged ? 'Remove image' : 'Close AI DETECTOR'} title={staged ? 'Remove image' : 'Close'} className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <DetectorStatusLine />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onAnalyze}
              disabled={!staged || busy || status.phase === 'error'}
              className="glass-blue-control inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold tracking-wider text-primary-foreground transition-all hover:brightness-110 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            >
              <ScanSearch className="size-4" />
              {loading && staged ? 'ANALYZE WHEN READY' : 'ANALYZE IMAGE'}
            </button>
            {staged && (
              <button type="button" onClick={onPick} className="inline-flex h-9 items-center rounded-full border border-border px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                Replace
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  )
}
