'use client'

import { Brain, Cpu, Database, ImagePlus, Info, Mic, Palette, Server, Sparkles, Trash2, User } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useRef, useState, type ChangeEvent } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { exportAllData } from '@/lib/db'
import { downloadJson } from '@/lib/export'
import { GATEWAY_URL, fetchStatus } from '@/lib/gateway-client'
import { cn } from '@/lib/utils'
import type { OmenStore } from '@/hooks/use-omen'
import type { Accent, Settings } from '@/types/chat'
import type { PersonalityId } from '@/lib/gateway/persona'
import { OmenMascot } from './mascot'

const SECTIONS = [
  { id: 'general', label: 'General', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'providers', label: 'AI Providers', icon: Server },
  { id: 'models', label: 'Model Selection', icon: Cpu },
  { id: 'personality', label: 'Personality', icon: Sparkles },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'data', label: 'Data & Privacy', icon: Database },
  { id: 'about', label: 'About', icon: Info },
] as const
type SectionId = (typeof SECTIONS)[number]['id']

const PERSONALITIES: { id: PersonalityId; label: string; desc: string }[] = [
  { id: 'best-friend', label: 'Friendly', desc: 'Warm, conversational, and supportive' },
  { id: 'professional', label: 'Professional', desc: 'Concise and polished' },
  { id: 'study', label: 'Study Assistant', desc: 'Step-by-step teaching' },
  { id: 'coding', label: 'Coding Assistant', desc: 'Senior pair-programmer' },
  { id: 'custom', label: 'Custom', desc: 'Your own instructions' },
]

const ACCENTS: { id: Accent; color: string }[] = [
  { id: 'blue', color: '#278bff' },
  { id: 'cyan', color: '#0fb5e8' },
  { id: 'indigo', color: '#4f6bff' },
  { id: 'violet', color: '#9b6bff' },
  { id: 'purple', color: '#c15cff' },
  { id: 'rose', color: '#f05f91' },
  { id: 'coral', color: '#ff765e' },
  { id: 'amber', color: '#e9a323' },
  { id: 'emerald', color: '#13b582' },
  { id: 'teal', color: '#14b8a6' },
]

const CF_MODELS = ['@cf/meta/llama-3.1-8b-instruct-fast', '@cf/meta/llama-3.2-3b-instruct', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/mistralai/mistral-small-3.1-24b-instruct']
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite']

async function optimizeProfilePhoto(file: File) {
  const supportedTypes = ['image/jpeg', 'image/png', 'image/webp']
  if (!supportedTypes.includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.')
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose an image smaller than 8 MB.')

  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const edge = Math.min(bitmap.width, bitmap.height)
    const left = (bitmap.width - edge) / 2
    const top = (bitmap.height - edge) / 2
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser could not process the image.')
    context.drawImage(bitmap, left, top, edge, edge, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', 0.82)
  } finally {
    bitmap.close()
  }
}

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl p-4">
      <h3 className="font-medium">{title}</h3>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="glass-subtle flex flex-wrap gap-1 rounded-xl p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('glass-control flex-1 rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition-all', value === o.value ? 'glass-blue-control bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function ModelSelect({ id, value, options, onChange }: { id: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="glass-input h-10 w-full rounded-xl px-3 font-mono text-sm outline-none">
      {(options.includes(value) ? options : [value, ...options]).map((m) => (
        <option key={m} value={m}>{m}</option>
      ))}
    </select>
  )
}

export function SettingsDialog({ open, onOpenChange, store }: { open: boolean; onOpenChange: (open: boolean) => void; store: OmenStore }) {
  const [section, setSection] = useState<SectionId>('general')
  const [newMemory, setNewMemory] = useState('')
  const photoInputRef = useRef<HTMLInputElement>(null)
  const { theme, setTheme } = useTheme()
  const { settings, updateSettings: set } = store
  const { data: status, error: statusError, mutate } = useSWR(open ? 'gateway-status' : null, fetchStatus, { refreshInterval: open ? 15000 : 0 })

  const handleProfilePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    try {
      set({ profilePhoto: await optimizeProfilePhoto(file) })
      toast.success('Profile photo updated.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the profile photo.')
    }
  }

  const providerState = (id: 'cloudflare' | 'gemini') => {
    const p = status?.providers.find((x) => x.id === id)
    if (!p) return { label: statusError ? 'Gateway unreachable' : 'Checking…', tone: 'muted' }
    if (!p.configured) return { label: 'Not configured', tone: 'muted' }
    if (p.cooldownUntil && p.cooldownUntil > Date.now()) return { label: `Cooling down · ${p.lastError?.message ?? 'temporarily unavailable'}`, tone: 'warn' }
    if (p.lastError) return { label: `Ready · last error: ${p.lastError.message}`, tone: 'warn' }
    return { label: 'Ready', tone: 'ok' }
  }

  const content: Record<SectionId, React.ReactNode> = {
    general: (
      <Card title="Profile customization" description="Personalize your local profile with a name and photo.">
        <div className="flex items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-cyan text-xl font-semibold text-primary-foreground" aria-hidden="true">
            {settings.profilePhoto ? <img src={settings.profilePhoto} alt="" className="size-full object-cover" /> : (settings.userName || 'You').charAt(0).toUpperCase()}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={photoInputRef} id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProfilePhoto} className="sr-only" aria-label="Choose profile photo" />
            <Button type="button" variant="outline" size="sm" onClick={() => photoInputRef.current?.click()}>
              <ImagePlus data-icon="inline-start" /> {settings.profilePhoto ? 'Change photo' : 'Add photo'}
            </Button>
            {settings.profilePhoto && (
              <Button type="button" variant="ghost" size="sm" onClick={() => { set({ profilePhoto: undefined }); toast.success('Profile photo removed.') }}>
                Remove photo
              </Button>
            )}
            <p className="w-full text-xs text-muted-foreground">JPG, PNG, or WebP · max 8 MB. Cropped and optimized on this device.</p>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="omen-name">What should OMEN call you?</Label>
          <Input id="omen-name" value={settings.userName} maxLength={60} placeholder="Your name" onChange={(e) => set({ userName: e.target.value })} />
        </div>
        <Row label="Web search by default" hint="Uses the free search provider configured on your gateway.">
          <Switch checked={settings.webSearch} onCheckedChange={(v) => set({ webSearch: v })} aria-label="Web search by default" />
        </Row>
      </Card>
    ),
    appearance: (
      <>
        <Card title="Appearance" description="A little space for you, tuned just how you like it.">
          <Segmented label="Theme" value={(theme ?? 'system') as 'dark' | 'light' | 'system'} onChange={setTheme} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' }]} />
          <Segmented label="Visual preset" value={settings.appearance!.preset} onChange={(preset) => set({ appearance: { preset } })} options={[{ value: 'immersive', label: 'Immersive' }, { value: 'minimal', label: 'Minimal' }, { value: 'comfortable', label: 'Comfortable' }]} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5"><Label htmlFor="bubble-style">Message bubbles</Label><select id="bubble-style" value={settings.appearance!.bubbleStyle} onChange={(event) => set({ appearance: { bubbleStyle: event.target.value as 'soft' | 'minimal' } })} className="glass-input h-10 rounded-xl px-3 text-sm"><option value="soft">Soft</option><option value="minimal">Minimal</option></select></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="conversation-width">Conversation width</Label><select id="conversation-width" value={settings.appearance!.conversationWidth} onChange={(event) => set({ appearance: { conversationWidth: event.target.value as 'narrow' | 'comfortable' | 'wide' } })} className="glass-input h-10 rounded-xl px-3 text-sm"><option value="narrow">Narrow</option><option value="comfortable">Comfortable</option><option value="wide">Wide</option></select></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="message-spacing">Message spacing</Label><select id="message-spacing" value={settings.appearance!.messageSpacing} onChange={(event) => set({ appearance: { messageSpacing: event.target.value as 'compact' | 'comfortable' | 'relaxed' } })} className="glass-input h-10 rounded-xl px-3 text-sm"><option value="compact">Compact</option><option value="comfortable">Comfortable</option><option value="relaxed">Relaxed</option></select></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="chat-density">Chat density</Label><select id="chat-density" value={settings.appearance!.chatDensity} onChange={(event) => set({ appearance: { chatDensity: event.target.value as 'compact' | 'comfortable' | 'spacious' } })} className="glass-input h-10 rounded-xl px-3 text-sm"><option value="compact">Compact</option><option value="comfortable">Comfortable</option><option value="spacious">Spacious</option></select></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="font-size">Chat font size</Label><select id="font-size" value={settings.appearance!.fontSize} onChange={(event) => set({ appearance: { fontSize: event.target.value as 'small' | 'medium' | 'large' } })} className="glass-input h-10 rounded-xl px-3 text-sm"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="background-style">Background</Label><select id="background-style" value={settings.appearance!.background} onChange={(event) => set({ appearance: { background: event.target.value as 'ambient' | 'plain' } })} className="glass-input h-10 rounded-xl px-3 text-sm"><option value="ambient">Ambient</option><option value="plain">Plain</option></select></div>
          </div>
          <Row label="Accent intensity" hint={`${settings.appearance!.accentIntensity}%`}><input aria-label="Accent intensity" type="range" min="0" max="100" value={settings.appearance!.accentIntensity} onChange={(event) => set({ appearance: { accentIntensity: Number(event.target.value) } })} /></Row>
          <Row label="Glass transparency" hint={`${settings.appearance!.glassTransparency}%`}><input aria-label="Glass transparency" type="range" min="0" max="100" value={settings.appearance!.glassTransparency} onChange={(event) => set({ appearance: { glassTransparency: Number(event.target.value) } })} /></Row>
          <Row label="Surface contrast" hint={`${settings.appearance!.surfaceContrast}%`}><input aria-label="Surface contrast" type="range" min="0" max="100" value={settings.appearance!.surfaceContrast} onChange={(event) => set({ appearance: { surfaceContrast: Number(event.target.value) } })} /></Row>
          <Segmented label="Animation intensity" value={settings.appearance!.animationIntensity} onChange={(animationIntensity) => set({ appearance: { animationIntensity } })} options={[{ value: 'subtle', label: 'Subtle' }, { value: 'reduced', label: 'Reduced' }, { value: 'off', label: 'Off' }]} />
          <Row label="Interface sounds" hint="Optional conversation sounds."><Switch checked={settings.chatSounds} onCheckedChange={(chatSounds) => set({ chatSounds, appearance: { soundEffects: chatSounds } })} aria-label="Enable interface sounds" /></Row>
          <Row label="Accent colour">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Accent colour">
              {ACCENTS.map((a) => <button key={a.id} type="button" role="radio" aria-checked={settings.accent === a.id} aria-label={a.id} onClick={() => set({ accent: a.id })} className={cn('size-8 rounded-full ring-offset-2 ring-offset-background transition-all', settings.accent === a.id && 'ring-2 ring-foreground')} style={{ background: a.color }} />)}
            </div>
          </Row>
        </Card>
      </>
    ),
    providers: (
      <>
        <Card title="Routing" description="Auto tries Cloudflare first and silently falls back to Gemini on quota or outage.">
          <Segmented
            label="Provider mode"
            value={settings.providerMode}
            onChange={(v) => set({ providerMode: v })}
            options={[{ value: 'auto', label: 'Auto' }, { value: 'cloudflare', label: 'Cloudflare only' }, { value: 'gemini', label: 'Gemini only' }]}
          />
        </Card>
        {(['cloudflare', 'gemini'] as const).map((id) => {
          const s = providerState(id)
          return (
            <Card key={id} title={id === 'cloudflare' ? 'Cloudflare Workers AI' : 'Google Gemini (free tier)'}>
              <Row label="Enabled" hint={s.label}>
                <div className="flex items-center gap-3">
                  <span className={cn('size-2 rounded-full', s.tone === 'ok' ? 'bg-emerald-400' : s.tone === 'warn' ? 'bg-amber-400' : 'bg-muted-foreground/50')} aria-hidden="true" />
                  <Switch checked={settings.enabled[id]} onCheckedChange={(v) => set({ enabled: { ...settings.enabled, [id]: v } })} aria-label={`Enable ${id}`} />
                </div>
              </Row>
            </Card>
          )
        })}
        <p className="px-1 text-xs text-muted-foreground">
          Gateway: <code className="font-mono">{GATEWAY_URL}</code> · {status ? (status.runtime === 'cloudflare-worker' ? 'Cloudflare Worker' : 'Vercel') : '—'}{' '}
          <button type="button" className="underline underline-offset-2" onClick={() => mutate()}>Refresh</button>
        </p>
      </>
    ),
    models: (
      <>
        <Card title="Cloudflare model" description="Free-tier eligible Workers AI models.">
          <ModelSelect id="cf-model" value={settings.models.cloudflare} options={CF_MODELS} onChange={(v) => set({ models: { ...settings.models, cloudflare: v } })} />
        </Card>
        <Card title="Gemini model" description="Models available on the Gemini free tier.">
          <ModelSelect id="gm-model" value={settings.models.gemini} options={GEMINI_MODELS} onChange={(v) => set({ models: { ...settings.models, gemini: v } })} />
        </Card>
        <Card title="Creativity" description={`Temperature ${settings.temperature.toFixed(1)}`}>
          <input type="range" min={0} max={1.2} step={0.1} value={settings.temperature} onChange={(e) => set({ temperature: Number(e.target.value) })} aria-label="Temperature" className="w-full accent-[var(--primary)]" />
        </Card>
      </>
    ),
    personality: (
      <Card title="Personality mode">
        <div className="grid gap-2 sm:grid-cols-2">
          {PERSONALITIES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={settings.personality === p.id}
              onClick={() => set({ personality: p.id })}
              className={cn('rounded-xl border px-3 py-2.5 text-left transition-all', settings.personality === p.id ? 'border-primary bg-primary/12' : 'border-border hover:border-primary/40')}
            >
              <span className="block text-sm font-medium">{p.label}</span>
              <span className="block text-xs text-muted-foreground">{p.desc}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="omen-custom">Custom instructions</Label>
          <Textarea id="omen-custom" value={settings.customInstructions} maxLength={2000} placeholder="e.g. Keep answers short. I'm a B.Tech student in Pune." onChange={(e) => set({ customInstructions: e.target.value })} className="glass-input" />
        </div>
      </Card>
    ),
    memory: (
      <Card title="Local memory" description='OMEN only remembers what is listed here. Say "remember that …" in chat or add items below.'>
        <Row label="Use memory in replies">
          <Switch checked={settings.memoryEnabled} onCheckedChange={(v) => set({ memoryEnabled: v })} aria-label="Use memory" />
        </Row>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!newMemory.trim()) return
            store.addMemory(newMemory)
            setNewMemory('')
          }}
        >
          <Input value={newMemory} onChange={(e) => setNewMemory(e.target.value)} placeholder="e.g. I prefer Hinglish replies" aria-label="New memory" />
          <Button type="submit">Add</Button>
        </form>
        {store.memories.length ? (
          <ul className="flex flex-col gap-1.5">
            {store.memories.map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-xl bg-background/50 px-3 py-2 text-sm">
                <span className="flex-1 [overflow-wrap:anywhere]">{m.text}</span>
                <button type="button" onClick={() => store.removeMemory(m.id)} aria-label={`Forget: ${m.text}`} className="rounded-md p-1 text-muted-foreground hover:text-destructive">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No memories saved.</p>
        )}
        {store.memories.length > 0 && (
          <Button variant="outline" onClick={() => store.clearMemories().then(() => toast.success('Memory cleared.'))}>Clear all memories</Button>
        )}
      </Card>
    ),
    voice: (
      <>
        <Card title="Voice input" description="Uses your browser's built-in speech recognition. Free, no keys needed.">
          <Segmented
            label="Voice language"
            value={settings.voiceLang}
            onChange={(v) => set({ voiceLang: v })}
            options={[{ value: 'auto', label: 'Auto' }, { value: 'en-IN', label: 'English (IN)' }, { value: 'hi-IN', label: 'हिंदी' }, { value: 'en-US', label: 'English (US)' }]}
          />
        </Card>
        <Card title="Chat sounds" description="Play the provided sounds when chats start, end, and OMEN replies.">
          <Row label="Enable chat sounds" hint="Sound playback follows your browser's audio permissions.">
            <Switch checked={settings.chatSounds} onCheckedChange={(v) => set({ chatSounds: v })} aria-label="Enable chat sounds" />
          </Row>
        </Card>
      </>
    ),
    data: (
      <>
        <Card title="Your data stays here" description="Chats, memories and settings are stored in this browser (IndexedDB). Messages are sent to the AI provider only to generate a reply.">
          <Button variant="outline" onClick={async () => downloadJson(`omen-backup-${new Date().toISOString().slice(0, 10)}.json`, await exportAllData())}>Export all data (JSON)</Button>
        </Card>
        <Card title="Danger zone">
          <Button
            variant="destructive"
            onClick={async () => {
              if (!window.confirm('Delete all chats, memories and settings from this device? This cannot be undone.')) return
              await store.wipeEverything()
              toast.success('All local data deleted.')
              onOpenChange(false)
            }}
          >
            Delete everything
          </Button>
        </Card>
      </>
    ),
    about: (
      <Card title="OMEN AI">
        <div className="flex items-center gap-4">
          <OmenMascot size={72} float />
          <div className="text-sm">
            <p className="font-medium">A personal AI chat site by Yash.</p>
            <p className="text-muted-foreground">Chat history is saved in this browser. Messages are sent to the configured AI service for replies, which requires an internet connection.</p>
          </div>
        </div>
      </Card>
    ),
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong flex h-[min(42rem,90dvh)] w-[calc(100vw-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-3xl">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription className="sr-only">Configure OMEN AI</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav aria-label="Settings sections" className="scrollbar-thin flex shrink-0 gap-1 overflow-x-auto border-b border-border p-2 sm:w-52 sm:flex-col sm:overflow-y-auto sm:border-r sm:border-b-0">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                aria-current={section === s.id ? 'page' : undefined}
                className={cn('flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm whitespace-nowrap transition-colors', section === s.id ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}
              >
                <s.icon className={cn('size-4', section === s.id && 'text-primary')} /> {s.label}
              </button>
            ))}
          </nav>
          <div key={section} className="scrollbar-thin flex-1 animate-in fade-in slide-in-from-bottom-1 space-y-3 overflow-y-auto p-4 duration-300">
            {content[section]}
            <a
              href="https://instagram.com/c0deryash"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Made by Yash. Visit Yash on Instagram (opens in a new tab)."
              className="flex w-fit items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <img src="https://thesvg.org/icons/instagram/default.svg" alt="" aria-hidden="true" className="size-4" />
              <span>Made by Yash</span>
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export type { Settings }
