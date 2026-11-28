'use client'

import Image from 'next/image'
import { AlertTriangle, Bookmark, Check, Copy, FileText, Globe, ImageIcon, MoreHorizontal, Pencil, RefreshCw, Shuffle, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { memo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/types/chat'
import { Markdown } from './markdown'
import { OmenWheel } from './mascot'
import { DetectionCard } from './detection-card'
import { imagePreview } from '@/lib/detector/session-images'

const providerLabel = (p?: string) => (p === 'gemini' ? 'Gemini' : p === 'cloudflare' ? 'Cloudflare AI' : '')

function time(t: number) {
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5 py-1 text-sm text-muted-foreground">
      <OmenWheel size={26} />
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot size-1.5 rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </span>
      <span className="sr-only">OMEN is thinking</span>
    </div>
  )
}

function ActionButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="glass-control hidden size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:inline-flex"
    >
      {children}
    </button>
  )
}

function MobileAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        onClick()
        event.currentTarget.closest('details')?.removeAttribute('open')
      }}
      className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm text-popover-foreground hover:bg-accent"
    >
      {children}
      <span>{label}</span>
    </button>
  )
}

export const MessageItem = memo(function MessageItem({
  message,
  isLast,
  disabled,
  onRegenerate,
  onEdit,
  onDelete,
  onBookmark,
  isBookmarked,
  bubbleStyle,
  onRetryDetection,
}: {
  onRetryDetection: (id: string) => void
  message: ChatMessage
  isLast: boolean
  disabled: boolean
  onRegenerate: (id: string) => void
  onEdit: (id: string, content: string) => void
  onDelete: (id: string) => void
  onBookmark: (message: ChatMessage) => void
  isBookmarked: boolean
  bubbleStyle: 'soft' | 'minimal'
}) {
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(message.content)
  const isUser = message.role === 'user'
  const streaming = message.status === 'streaming'
  const isDetection = Boolean(message.detection || message.detectionRequest)
  const requestPreview = message.detectionRequest ? imagePreview(message.id) : undefined

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Could not copy this message')
    }
  }

  return (
    <motion.article data-omen-motion
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={cn('group flex w-full gap-3', isUser ? 'justify-end' : 'justify-start')}
      aria-label={isUser ? 'Your message' : 'OMEN AI reply'}
    >
      {!isUser && (
        <div className="mt-1 hidden shrink-0 sm:block">
          <div className="glass flex size-9 items-center justify-center overflow-hidden rounded-xl">
            <Image
              src="/THIS%20PHOTO%20WE%20WILL%20SEE%20WHEN%20CHATTING%20EITH%20THE%20AI.jpg"
              alt="OMEN AI peeking over a laptop"
              width={36}
              height={36}
              className="size-9 object-cover"
              draggable={false}
            />
          </div>
        </div>
      )}
      <div className={cn('flex min-w-0 flex-col gap-1.5', isUser ? 'max-w-[88%] items-end sm:max-w-[75%]' : 'w-full max-w-full sm:max-w-[85%]')}>
        {message.attachments?.length ? (
          <div className={cn('flex flex-wrap gap-1.5', isUser && 'justify-end')}>
            {message.attachments.map((a) => (
              <span key={a.id} className="glass inline-flex max-w-56 items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground">
                {a.kind === 'image' ? <ImageIcon className="size-3.5 shrink-0" /> : <FileText className="size-3.5 shrink-0" />}
                <span className="truncate">{a.name}</span>
              </span>
            ))}
          </div>
        ) : null}
        {requestPreview && (
          // eslint-disable-next-line @next/next/no-img-element -- in-memory object URL
          <img src={requestPreview} alt={`Image sent to AI DETECTOR: ${message.content.split(': ').slice(1).join(': ')}`} className="max-h-40 rounded-xl object-cover" />
        )}

        {editing ? (
          <div className="glass w-full min-w-[min(100%,20rem)] rounded-2xl p-2">
            <Textarea value={value} onChange={(e) => setValue(e.target.value)} className="min-h-20 border-0 bg-transparent shadow-none focus-visible:ring-0" autoFocus aria-label="Edit message" />
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setValue(message.content) }}>Cancel</Button>
              <Button size="sm" onClick={() => { setEditing(false); onEdit(message.id, value) }} disabled={!value.trim()}>Save & resend</Button>
            </div>
          </div>
        ) : isUser ? (
          <div className={cn('glass-user-message rounded-2xl rounded-br-md bg-gradient-to-br from-primary to-[color-mix(in_oklab,var(--primary)_70%,var(--cyan))] px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-primary-foreground [overflow-wrap:anywhere]', bubbleStyle === 'minimal' && 'rounded-xl border border-border bg-accent text-foreground shadow-none')}>
            {message.content}
          </div>
        ) : (
          <div className="glass-assistant-message w-full rounded-xl px-4 py-3 sm:bg-transparent">
            {message.notes?.length ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {message.notes.map((n, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary">
                    <Shuffle className="size-3" /> {n}
                  </span>
                ))}
              </div>
            ) : null}
            {message.detection ? (
              <DetectionCard messageId={message.id} detection={message.detection} onRetry={() => onRetryDetection(message.id)} disabled={disabled} />
            ) : streaming && !message.content ? (
              <TypingIndicator />
            ) : (
              <div className={cn(streaming && 'stream-caret')}>
                <Markdown content={message.content} />
              </div>
            )}
            {message.status === 'stopped' && <p className="mt-2 text-xs text-muted-foreground">Generation stopped.</p>}
            {message.error && (
              <div role="alert" className="mt-2 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="flex-1">
                  <p>{message.error.message}</p>
                  {message.error.retryable && isLast && (
                    <button type="button" onClick={() => onRegenerate(message.id)} className="mt-1 font-medium underline underline-offset-2" disabled={disabled}>
                      Try again
                    </button>
                  )}
                </div>
              </div>
            )}
            {message.sources?.length ? (
              <div className="mt-3 border-t border-border pt-2">
                <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-muted-foreground"><Globe className="size-3.5" /> Sources</p>
                <ol className="flex flex-wrap gap-1.5">
                  {message.sources.map((s, i) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-60 items-center gap-1 rounded-md bg-accent px-2 py-0.5 text-xs text-foreground/80 hover:text-foreground">
                        <span className="text-primary">{i + 1}</span>
                        <span className="truncate">{s.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        )}

        {!editing && !streaming && (
          <div className={cn('flex items-center gap-0.5 text-xs text-muted-foreground transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100', isUser && 'flex-row-reverse')}>
            <span className="px-1.5 tabular-nums">{time(message.createdAt)}</span>
            {!isUser && message.provider && <span className="px-1.5">· {providerLabel(message.provider)}</span>}
            {message.content && (
              <ActionButton label={copied ? 'Copied' : 'Copy message'} onClick={copy}>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </ActionButton>
            )}
            {isUser && !disabled && !isDetection && (
              <ActionButton label="Edit message" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" />
              </ActionButton>
            )}
            {!isUser && message.content && <ActionButton label={isBookmarked ? 'Remove bookmark' : 'Bookmark reply'} onClick={() => onBookmark(message)}><Bookmark className={cn('size-3.5', isBookmarked && 'fill-current text-primary')} /></ActionButton>}
            {isUser && !disabled && <ActionButton label="Delete message" onClick={() => onDelete(message.id)}><Trash2 className="size-3.5" /></ActionButton>}
            {!isUser && isLast && !disabled && !isDetection && <ActionButton label="Regenerate reply" onClick={() => onRegenerate(message.id)}><RefreshCw className="size-3.5" /></ActionButton>}
            {!isUser && !disabled && <ActionButton label="Delete message" onClick={() => onDelete(message.id)}><Trash2 className="size-3.5" /></ActionButton>}
            <details className="relative sm:hidden">
              <summary aria-label={`More actions for ${isUser ? 'your message' : "OMEN's reply"}`} title="More message actions" className="glass-control flex size-8 cursor-pointer list-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden">
                <MoreHorizontal className="size-4" />
                <span className="sr-only">More message actions</span>
              </summary>
              <div role="group" aria-label="Message actions" className="glass-strong absolute bottom-full right-0 z-20 mb-2 flex min-w-48 flex-col gap-0.5 rounded-xl p-1.5 text-popover-foreground">
                {message.content && <MobileAction label="Copy message" onClick={() => { void copy() }}><Copy className="size-4" /></MobileAction>}
                {isUser && !disabled && !isDetection && <MobileAction label="Edit and resend" onClick={() => setEditing(true)}><Pencil className="size-4" /></MobileAction>}
                {!isUser && message.content && <MobileAction label={isBookmarked ? 'Remove bookmark' : 'Save reply'} onClick={() => onBookmark(message)}><Bookmark className={cn('size-4', isBookmarked && 'fill-current text-primary')} /></MobileAction>}
                {!isUser && isLast && !disabled && !isDetection && <MobileAction label="Regenerate reply" onClick={() => onRegenerate(message.id)}><RefreshCw className="size-4" /></MobileAction>}
                {!disabled && <MobileAction label="Delete message" onClick={() => onDelete(message.id)}><Trash2 className="size-4" /></MobileAction>}
              </div>
            </details>
            <span className="sr-only" aria-live="polite">{copied ? 'Message copied to clipboard' : ''}</span>
          </div>
        )}
      </div>
    </motion.article>
  )
})
