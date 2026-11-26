import type { ImagePart, ProviderId, ProviderMode } from '@/lib/gateway/types'
import type { PersonalityId } from '@/lib/gateway/persona'

export interface Attachment {
  id: string
  name: string
  kind: 'pdf' | 'text' | 'image'
  size: number
  /** Extracted text for PDF / TXT files. */
  text?: string
  image?: ImagePart
  /** Object URL for previews (not persisted). */
  previewUrl?: string
}

export interface Source {
  title: string
  url: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  attachments?: Omit<Attachment, 'previewUrl'>[]
  provider?: ProviderId
  model?: string
  fallbackFrom?: ProviderId
  notes?: string[]
  sources?: Source[]
  error?: { code: string; message: string; retryable: boolean }
  status?: 'streaming' | 'done' | 'error' | 'stopped'
}

export interface Conversation {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  pinned: boolean
  temporary?: boolean
  messages: ChatMessage[]
}

export interface Memory {
  id: string
  text: string
  createdAt: number
}

export type ThemeMode = 'dark' | 'light' | 'system'
export type Accent = 'blue' | 'cyan' | 'indigo' | 'emerald'

export interface Settings {
  userName: string
  personality: PersonalityId
  customInstructions: string
  providerMode: ProviderMode
  enabled: Record<ProviderId, boolean>
  models: Record<ProviderId, string>
  memoryEnabled: boolean
  voiceLang: 'auto' | 'en-IN' | 'hi-IN' | 'en-US'
  accent: Accent
  temperature: number
  webSearch: boolean
  chatSounds: boolean
  profilePhoto?: string
}
