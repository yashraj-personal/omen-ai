'use client'

import Image from 'next/image'
import { AlertTriangle, Check, Copy, FileText, Globe, ImageIcon, Pencil, RefreshCw, Shuffle } from 'lucide-react'
import { motion } from 'motion/react'
import { memo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/types/chat'
import { Markdown } from './markdown'
import { OmenWheel } from './mascot'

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
      className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      {children}
    </button>
  )
}

export const MessageItem = memo(function MessageItem({
  message,
  isLast,
  disabled,
  onRegenerate,
  onEdit,
}: {
  message: ChatMessage
  isLast: boolean
  disabled: boolean
  onRegenerate: (id: string) => void
  onEdit: (id: string, content: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(message.content)
  const isUser = message.role === 'user'
  const streaming = message.status === 'streaming'

  const copy = async () => {
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <motion.article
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

        {editing ? (
          <div className="glass w-full min-w-[min(100%,20rem)] rounded-2xl p-2">
            <Textarea value={value} onChange={(e) => setValue(e.target.value)} className="min-h-20 border-0 bg-transparent shadow-none focus-visible:ring-0" autoFocus aria-label="Edit message" />
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setValue(message.content) }}>Cancel</Button>
              <Button size="sm" onClick={() => { setEditing(false); onEdit(message.id, value) }} disabled={!value.trim()}>Save & resend</Button>
            </div>
          </div>
        ) : isUser ? (
          <div className="rounded-2xl rounded-br-md bg-gradient-to-br from-primary to-[color-mix(in_oklab,var(--primary)_70%,var(--cyan))] px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-primary-foreground shadow-lg shadow-primary/20 [overflow-wrap:anywhere]">
            {message.content}
          </div>
        ) : (
          <div className="glass w-full rounded-2xl rounded-tl-md px-4 py-3">
            {message.notes?.length ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {message.notes.map((n, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary">
                    <Shuffle className="size-3" /> {n}
                  </span>
                ))}
              </div>
            ) : null}
            {streaming && !message.content ? (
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
            {isUser && !disabled && (
              <ActionButton label="Edit message" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" />
              </ActionButton>
            )}
            {!isUser && isLast && !disabled && (
              <ActionButton label="Regenerate reply" onClick={() => onRegenerate(message.id)}>
                <RefreshCw className="size-3.5" />
              </ActionButton>
            )}
          </div>
        )}
      </div>
    </motion.article>
  )
})
