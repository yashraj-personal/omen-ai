'use client'

import { Bookmark, Brain, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { Memory, SavedMoment } from '@/types/chat'
import type { OmenStore } from '@/hooks/use-omen'

const categories: { id: NonNullable<Memory['category']>; label: string }[] = [
  { id: 'preferences', label: 'Preferences' },
  { id: 'interests', label: 'Interests' },
  { id: 'communication', label: 'Communication style' },
  { id: 'personal', label: 'Personal' },
]

function formatDate(value: number) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function PersonalLibrary({ store, view, onOpenConversation }: { store: OmenStore; view: 'memory' | 'saved'; onOpenConversation: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [category, setCategory] = useState<NonNullable<Memory['category']>>('personal')
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const memories = useMemo(() => store.memories.filter((item) => !query || item.text.toLowerCase().includes(query.toLowerCase())), [store.memories, query])
  const saved = useMemo(() => store.savedMoments.filter((item) => !query || `${item.message.content} ${item.conversationTitle}`.toLowerCase().includes(query.toLowerCase())), [store.savedMoments, query])

  const addMemory = async () => {
    if (!draft.trim()) return
    await store.addMemory(draft.trim(), category)
    setDraft('')
    toast.success('Memory saved on this device.')
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:py-10" aria-label={view === 'memory' ? 'Things OMEN Remembers' : 'Saved moments'}>
      <header>
        <p className="text-xs font-medium tracking-[0.16em] text-primary uppercase">Your personal space</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{view === 'memory' ? 'Things OMEN Remembers' : 'Saved'}</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{view === 'memory' ? 'A little context you’ve chosen to keep, so our conversations can feel more personal. Stored locally on this device.' : 'Responses you’ve bookmarked, kept close and stored locally on this device.'}</p>
      </header>

      {view === 'saved' && <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-background/35 px-3">
        <Search className="size-4 text-muted-foreground" aria-hidden="true" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved messages" aria-label="Search saved messages" className="border-0 bg-transparent shadow-none focus-visible:ring-0" />
      </div>}

      {view === 'memory' && <section className="flex flex-col gap-4" aria-labelledby="memory-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Brain className="size-4 text-primary" /><h2 id="memory-heading" className="font-medium">Things OMEN Remembers</h2><span className="text-xs text-muted-foreground">{store.memories.length}</span></div>
          <Button type="button" variant={store.settings.memoryEnabled ? 'outline' : 'secondary'} size="sm" onClick={() => store.updateSettings({ memoryEnabled: !store.settings.memoryEnabled })} aria-pressed={store.settings.memoryEnabled}>{store.settings.memoryEnabled ? 'Memory on' : 'Memory off'}</Button>
        </div>
        <div className="rounded-2xl border border-border/70 bg-background/25 p-4">
          <label htmlFor="new-memory" className="mb-2 block text-sm font-medium">Add a memory</label>
          <Textarea id="new-memory" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="For example: I prefer concise explanations." maxLength={500} className="min-h-20 resize-y bg-background/40" />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="sr-only" htmlFor="memory-category">Memory category</label>
            <select id="memory-category" value={category} onChange={(event) => setCategory(event.target.value as NonNullable<Memory['category']>)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground">{categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
            <Button type="button" size="sm" onClick={addMemory} disabled={!draft.trim()}><Plus data-icon="inline-start" /> Save memory</Button>
          </div>
        </div>
        {memories.length ? <ul className="flex flex-col gap-2">{memories.map((item) => (
          <li key={item.id} className="rounded-xl border border-border/60 bg-background/20 p-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {editing === item.id ? <Textarea aria-label="Edit memory" value={editText} onChange={(event) => setEditText(event.target.value)} maxLength={500} className="min-h-16" /> : <p className="text-sm leading-relaxed">{item.text}</p>}
                <p className="mt-2 text-xs text-muted-foreground">{categories.find((entry) => entry.id === item.category)?.label ?? 'Personal'} · {formatDate(item.createdAt)}</p>
              </div>
              {editing === item.id ? <div className="flex gap-1"><Button size="icon" variant="ghost" aria-label="Save memory changes" onClick={async () => { await store.updateMemory(item.id, editText, item.category); setEditing(null) }}><Check /></Button><Button size="icon" variant="ghost" aria-label="Cancel editing memory" onClick={() => setEditing(null)}><X /></Button></div> : <div className="flex gap-1"><Button size="icon" variant="ghost" aria-label="Edit memory" onClick={() => { setEditing(item.id); setEditText(item.text) }}><Pencil /></Button><Button size="icon" variant="ghost" aria-label="Delete memory" onClick={() => store.removeMemory(item.id)}><Trash2 /></Button></div>}
            </div>
          </li>
        ))}</ul> : <p className="rounded-xl border border-dashed border-border/70 p-5 text-sm text-muted-foreground">No memories yet. Add one above, or ask OMEN to remember something.</p>}
        {store.memories.length > 0 && <Button type="button" variant="ghost" className="self-start text-destructive hover:text-destructive" onClick={() => { if (window.confirm('Clear all saved memories?')) store.clearMemories() }}>Clear all memories</Button>}
      </section>}

      {view === 'saved' && <section className="flex flex-col gap-4" aria-labelledby="saved-heading">
        <div className="flex items-center gap-2"><Bookmark className="size-4 text-primary" /><h2 id="saved-heading" className="font-medium">Saved moments</h2><span className="text-xs text-muted-foreground">{store.savedMoments.length}</span></div>
        {saved.length ? <ul className="flex flex-col gap-2">{saved.map((item) => <SavedCard key={item.id} item={item} onOpen={() => onOpenConversation(item.conversationId)} onRemove={() => store.removeSavedMoment(item.id)} />)}</ul> : <p className="rounded-xl border border-dashed border-border/70 p-5 text-sm text-muted-foreground">Nothing saved yet. Bookmark a reply to keep it close.</p>}
      </section>}
    </section>
  )
}

function SavedCard({ item, onOpen, onRemove }: { item: SavedMoment; onOpen: () => void; onRemove: () => void }) {
  return <li className="rounded-xl border border-border/60 bg-background/20 p-4"><div className="flex items-start gap-3"><button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><p className="line-clamp-4 text-sm leading-relaxed">{item.message.content}</p><p className="mt-3 text-xs text-muted-foreground">From <span className="text-foreground/80">{item.conversationTitle}</span> · {formatDate(item.savedAt)}</p></button><Button type="button" size="icon" variant="ghost" aria-label="Remove saved moment" onClick={onRemove}><Trash2 /></Button></div></li>
}
