import type { ImagePart, ProviderId, ProviderMode } from '@/lib/gateway/types'
import type { PersonalityId } from '@/lib/gateway/persona'
import type { DetectionResult } from '@/lib/detector/types'

/** OMEN VISION report attached to an assistant message (from local inference only). */
export interface DetectionInfo {
  status: 'analyzing' | 'done' | 'error'
  imageName: string
  result?: DetectionResult
  error?: string
}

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
  detection?: DetectionInfo
  /** User message that asked AI DETECTOR to analyze an image. */
  detectionRequest?: boolean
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
  category?: 'preferences' | 'interests' | 'communication' | 'personal'
}

export interface SavedMoment {
  id: string
  conversationId: string
  conversationTitle: string
  message: ChatMessage
  savedAt: number
}

export interface AppearanceSettings {
  preset: 'immersive' | 'minimal' | 'comfortable'
  bubbleStyle: 'soft' | 'minimal'
  conversationWidth: 'narrow' | 'comfortable' | 'wide'
  messageSpacing: 'compact' | 'comfortable' | 'relaxed'
  chatDensity: 'compact' | 'comfortable' | 'spacious'
  fontSize: 'small' | 'medium' | 'large'
  accentIntensity: number
  glassTransparency: number
  surfaceContrast: number
  background: 'ambient' | 'plain'
  animationIntensity: 'subtle' | 'reduced' | 'off'
  soundEffects: boolean
}

export type ThemeMode = 'dark' | 'light' | 'system'
export type Accent = 'blue' | 'cyan' | 'indigo' | 'violet' | 'purple' | 'rose' | 'coral' | 'amber' | 'emerald' | 'teal'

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
  appearance?: AppearanceSettings
}
