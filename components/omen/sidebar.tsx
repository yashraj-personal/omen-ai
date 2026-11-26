'use client'

import Link from 'next/link'
import { Bookmark, Brain, Ghost, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, Settings2, Trash2, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { exportAsMarkdown, exportAsPdf, exportAsText } from '@/lib/export'
import { cn } from '@/lib/utils'
import type { Conversation } from '@/types/chat'
import { OmenMascot } from './mascot'

export function Sidebar({
  conversations,
  activeId,
  userName,
  profilePhoto,
  onNew,
  onTemporary,
  onSelect,
  onRename,
  onPin,
  onDelete,
  onSettings,
  onOpenMemory,
  onOpenSaved,
  currentView,
}: {
  conversations: Conversation[]
  activeId: string | null
  userName: string
  profilePhoto?: string
  onNew: () => void
  onTemporary: () => void
  onSelect: (id: string) => void
  onRename: (id: string, title: string) => void
  onPin: (id: string) => void
  onDelete: (id: string) => void
  onSettings: () => void
  onOpenMemory: () => void
  onOpenSaved: () => void
  currentView: 'chat' | 'memory' | 'saved'
}) {
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((c) => c.title.toLowerCase().includes(q) || c.messages.some((m) => m.content.toLowerCase().includes(q)))
  }, [conversations, query])

  const pinned = filtered.filter((c) => c.pinned)
  const recent = filtered.filter((c) => !c.pinned)

  const renderItem = (c: Conversation) => (
    <li key={c.id} className="group relative">
      {renaming === c.id ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onRename(c.id, new FormData(e.currentTarget).get('title') as string)
            setRenaming(null)
          }}
        >
          <input
            name="title"
            defaultValue={c.title}
            autoFocus
            onBlur={(e) => { onRename(c.id, e.target.value); setRenaming(null) }}
            aria-label="Chat title"
            className="w-full rounded-xl border border-primary/50 bg-background/60 px-3 py-2 text-sm outline-none"
          />
        </form>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onSelect(c.id)}
            aria-current={activeId === c.id ? 'page' : undefined}
            className={cn(
              'flex w-full items-center gap-2 rounded-xl px-3 py-2 pr-9 text-left text-sm transition-colors',
              activeId === c.id ? 'bg-sidebar-accent text-foreground shadow-[inset_2px_0_0_var(--primary)]' : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
            )}
          >
            <span className="truncate">{c.title}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Options for ${c.title}`}
              className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground opacity-100 transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 data-[popup-open]:opacity-100"
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => setRenaming(c.id)}><Pencil /> Rename</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onPin(c.id)}>{c.pinned ? <PinOff /> : <Pin />} {c.pinned ? 'Unpin' : 'Pin'}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => exportAsText(c)}><Download /> Export .txt</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportAsMarkdown(c)}><Download /> Export .md</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportAsPdf(c)}><Download /> Export PDF</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => onDelete(c.id)}><Trash2 /> Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </li>
  )

  return (
    <div className="flex h-full flex-col gap-3 p-3 pt-safe">
      <div className="flex items-center gap-2.5 px-1 pt-2">
        <OmenMascot size={36} />
        <div className="leading-tight">
          <p className="font-semibold tracking-wide">OMEN AI</p>
          <p className="text-xs text-muted-foreground">Your best friend</p>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onNew}
          className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="size-4" /> New chat
        </button>
        <button
          type="button"
          onClick={onTemporary}
          title="Temporary chat (not saved)"
          aria-label="Start temporary chat"
          className="glass flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
        >
          <Ghost className="size-4" />
        </button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chats"
          aria-label="Search chats"
          className="h-10 w-full rounded-xl border border-border bg-background/40 pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50"
        />
      </div>

      <nav aria-label="Personal space" className="flex flex-col gap-1">
        <button type="button" onClick={onOpenMemory} aria-current={currentView === 'memory' ? 'page' : undefined} className={cn('flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors', currentView === 'memory' ? 'bg-sidebar-accent text-foreground' : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground')}><Brain className="size-4" /> Things OMEN Remembers</button>
        <button type="button" onClick={onOpenSaved} aria-current={currentView === 'saved' ? 'page' : undefined} className={cn('flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors', currentView === 'saved' ? 'bg-sidebar-accent text-foreground' : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground')}><Bookmark className="size-4" /> Saved</button>
      </nav>

      <nav aria-label="Conversations" className="scrollbar-thin -mx-1 flex-1 overflow-y-auto px-1">
        {pinned.length > 0 && (
          <section className="mb-3">
            <h2 className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Pinned</h2>
            <ul className="flex flex-col gap-0.5">{pinned.map(renderItem)}</ul>
          </section>
        )}
        <section>
          <h2 className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Recent</h2>
          {recent.length ? (
            <ul className="flex flex-col gap-0.5">{recent.map(renderItem)}</ul>
          ) : (
            <p className="px-3 py-2 text-sm text-muted-foreground">{query ? 'No chats match your search.' : 'No chats yet. Say hi!'}</p>
          )}
        </section>
      </nav>

      <nav aria-label="Support and legal" className="flex items-center justify-center gap-x-3 px-1 text-[11px] text-muted-foreground">
        <Link href="/support" className="rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Support</Link>
        <Link href="/privacy" className="rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Privacy Policy</Link>
        <a href="https://instagram.com/c0deryash" target="_blank" rel="noopener noreferrer" aria-label="Yash on Instagram (opens in a new tab)" className="inline-flex items-center gap-1 rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <img src="https://thesvg.org/icons/instagram/default.svg" alt="" aria-hidden="true" className="size-3" />
          Yash
        </a>
      </nav>

      <button
        type="button"
        onClick={onSettings}
        className="glass flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:border-primary/40"
      >
        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-cyan text-sm font-semibold text-primary-foreground" aria-hidden="true">
          {profilePhoto ? <img src={profilePhoto} alt="" className="size-full object-cover" /> : (userName || 'You').charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{userName || 'You'}</span>
          <span className="block text-xs text-muted-foreground">Local profile</span>
        </span>
        <Settings2 className="size-4 text-muted-foreground" aria-label="Settings" />
      </button>
    </div>
  )
}
