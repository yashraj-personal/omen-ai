'use client'

import { ArrowUp, FileText, Globe, Mic, Paperclip, ScanSearch, Square, X } from 'lucide-react'
import { detector } from '@/lib/detector/client'
import { DETECTOR_LIMITS } from '@/lib/detector/config'
import { DetectorPanel, type StagedImage } from './detector-panel'
import { AnimatePresence, motion } from 'motion/react'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useVoice } from '@/hooks/use-voice'
import { ACCEPT, FileValidationError, MAX_ATTACHMENTS, formatBytes, processFile } from '@/lib/files'
import { speechLangFor } from '@/lib/language'
import { cn } from '@/lib/utils'
import type { Attachment, Settings } from '@/types/chat'
import { OmenWheel } from './mascot'

export function Composer({
  onSend,
  onStop,
  isStreaming,
  settings,
  onToggleSearch,
  large,
  prefill,
  onAnalyzeImage,
}: {
  onSend: (text: string, attachments: Attachment[]) => void
  onAnalyzeImage: (file: File) => void
  onStop: () => void
  isStreaming: boolean
  settings: Settings
  onToggleSearch: () => void
  large?: boolean
  prefill?: { text: string; nonce: number }
}) {
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [processing, setProcessing] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const baseRef = useRef('')
  const detectorFileRef = useRef<HTMLInputElement>(null)
  const [detectorOpen, setDetectorOpen] = useState(false)
  const [staged, setStaged] = useState<StagedImage | null>(null)

  const stageImage = (file: File) => {
    if (!(DETECTOR_LIMITS.mimeTypes as readonly string[]).includes(file.type)) {
      toast.error(`"${file.name}" isn't supported. AI DETECTOR accepts JPG, PNG and WEBP images.`)
      return
    }
    if (file.size > DETECTOR_LIMITS.maxBytes) {
      toast.error(`"${file.name}" is larger than ${formatBytes(DETECTOR_LIMITS.maxBytes)}.`)
      return
    }
    setStaged((prev) => {
      if (prev) URL.revokeObjectURL(prev.url)
      return { file, url: URL.createObjectURL(file) }
    })
  }

  const openDetector = () => {
    setDetectorOpen(true)
    void detector.prepare()
    detectorFileRef.current?.click()
  }

  const closeDetector = () => {
    setStaged((prev) => {
      if (prev) URL.revokeObjectURL(prev.url)
      return null
    })
    setDetectorOpen(false)
  }

  const analyze = () => {
    if (!staged || isStreaming) return
    onAnalyzeImage(staged.file)
    URL.revokeObjectURL(staged.url)
    setStaged(null)
    setDetectorOpen(false)
  }

  const resize = useCallback(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [])

  useEffect(resize, [text, resize])

  useEffect(() => {
    if (!prefill) return
    setText(prefill.text)
    textareaRef.current?.focus()
  }, [prefill])

  const voice = useVoice((transcript, final) => {
    setText(`${baseRef.current}${baseRef.current && !baseRef.current.endsWith(' ') ? ' ' : ''}${transcript}`)
    if (final) baseRef.current = ''
  })

  useEffect(() => {
    if (voice.error) {
      toast.error(voice.error)
      voice.clearError()
    }
  }, [voice])

  const toggleMic = () => {
    if (voice.listening) return voice.stop()
    baseRef.current = text
    const lang = settings.voiceLang === 'auto' ? (text ? speechLangFor(text) : 'en-IN') : settings.voiceLang
    voice.start(lang)
  }

  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files)
    if (attachments.length + list.length > MAX_ATTACHMENTS) {
      toast.error(`You can attach up to ${MAX_ATTACHMENTS} files per message.`)
      return
    }
    setProcessing((n) => n + list.length)
    for (const file of list) {
      try {
        const att = await processFile(file)
        setAttachments((prev) => [...prev, att])
      } catch (error) {
        toast.error(error instanceof FileValidationError ? error.message : `Couldn't read "${file.name}".`)
      } finally {
        setProcessing((n) => n - 1)
      }
    }
  }

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((a) => a.id !== id)
    })
  }

  const canSend = (text.trim().length > 0 || attachments.length > 0) && processing === 0 && !isStreaming

  const submit = () => {
    if (!canSend) return
    if (voice.listening) voice.stop()
    onSend(text, attachments)
    attachments.forEach((a) => a.previewUrl && URL.revokeObjectURL(a.previewUrl))
    setText('')
    setAttachments([])
  }

  return (
    <div
      className={cn('glass-strong relative w-full rounded-3xl p-2 transition-shadow focus-within:glow-ring', large && 'sm:p-3')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
      }}
    >
      <AnimatePresence initial={false}>
        {detectorOpen && (
          <DetectorPanel staged={staged} busy={isStreaming} onPick={() => detectorFileRef.current?.click()} onRemove={staged ? () => setStaged((prev) => { if (prev) URL.revokeObjectURL(prev.url); return null }) : closeDetector} onAnalyze={analyze} />
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {(attachments.length > 0 || processing > 0) && (
          <motion.ul data-omen-motion initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex flex-wrap gap-2 overflow-hidden px-1 pt-1 pb-2">
            {attachments.map((a) => (
              <li key={a.id} className="glass-subtle relative flex items-center gap-2 rounded-xl py-1.5 pr-8 pl-1.5 text-xs">
                {a.previewUrl ? (
                  <Image src={a.previewUrl} alt={a.name} width={36} height={36} unoptimized className="size-9 rounded-lg object-cover" />
                ) : (
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary"><FileText className="size-4" /></span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="max-w-36 truncate font-medium">{a.name}</span>
                  <span className="text-muted-foreground">{formatBytes(a.size)}</span>
                </span>
                <button type="button" onClick={() => removeAttachment(a.id)} className="absolute top-1 right-1 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Remove ${a.name}`}>
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
            {processing > 0 && (
              <li className="glass-subtle flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-muted-foreground">
                <OmenWheel size={22} label="Reading file" /> Reading file…
              </li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>

      <label htmlFor="omen-input" className="sr-only">Message OMEN AI</label>
      <textarea
        id="omen-input"
        ref={textareaRef}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault()
            addFiles(e.clipboardData.files)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            e.preventDefault()
            submit()
          }
        }}
        placeholder={voice.listening ? 'Listening…' : 'Ask OMEN anything — English, हिंदी or Hinglish'}
        className={cn('scrollbar-thin block w-full resize-none bg-transparent px-3 py-2.5 text-base leading-relaxed outline-none placeholder:text-muted-foreground/80', large ? 'min-h-14' : 'min-h-11')}
      />

      <div className="flex items-center justify-between gap-2 px-1 pt-1">
        <div className="flex items-center gap-1">
          <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
          <ToolButton label="Attach files (PDF, TXT, images)" onClick={() => fileRef.current?.click()}>
            <Paperclip className="size-[18px]" />
          </ToolButton>
          <input ref={detectorFileRef} type="file" accept={DETECTOR_LIMITS.accept} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) stageImage(f); e.target.value = '' }} />
          <button
            type="button"
            onClick={openDetector}
            aria-pressed={detectorOpen}
            aria-label="AI DETECTOR — check if an image is AI-generated"
            title="AI DETECTOR — check if an image is AI-generated (runs locally)"
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tracking-wider transition-all sm:px-3',
              detectorOpen ? 'border-primary/50 bg-primary/15 text-primary' : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <ScanSearch className="size-4" />
            <span className="hidden min-[400px]:inline">AI DETECTOR</span>
          </button>
          <ToolButton label={voice.listening ? 'Stop voice input' : 'Voice input'} onClick={toggleMic} active={voice.listening}>
            <span className="relative flex items-center justify-center">
              {voice.listening && <span className="pulse-ring absolute inset-0 -m-1.5 rounded-full bg-destructive/50" />}
              <Mic className={cn('relative size-[18px]', voice.listening && 'text-destructive')} />
            </span>
          </ToolButton>
          <button
            type="button"
            onClick={onToggleSearch}
            aria-pressed={settings.webSearch}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-all',
              settings.webSearch ? 'border-primary/50 bg-primary/15 text-primary' : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <Globe className="size-4" />
            <span>Search</span>
          </button>
        </div>
        {isStreaming ? (
          <motion.button data-omen-motion whileTap={{ scale: 0.92 }} type="button" onClick={onStop} aria-label="Stop generating" className="glass-control flex size-10 items-center justify-center rounded-full bg-foreground text-background shadow-lg">
            <Square className="size-4 fill-current" />
          </motion.button>
        ) : (
          <motion.button data-omen-motion
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label="Send message"
            className="glass-blue-control flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all hover:brightness-110 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
          >
            <ArrowUp className="size-5" />
          </motion.button>
        )}
      </div>
    </div>
  )
}

function ToolButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn('glass-control inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground', active && 'bg-destructive/10')}
    >
      {children}
    </button>
  )
}
