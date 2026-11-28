'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import * as db from '@/lib/db'
import { detectionContext, summarize } from '@/lib/detector/classify'
import { detector } from '@/lib/detector/client'
import { imageFile, rememberImage } from '@/lib/detector/session-images'
import { attachmentsToContext } from '@/lib/files'
import { GatewayHttpError, search, streamChat } from '@/lib/gateway-client'
import { detectLanguage } from '@/lib/language'
import { looksSensitive, relevantMemories } from '@/lib/memory'
import type { AppearanceSettings, Attachment, ChatMessage, Conversation, Memory, SavedMoment, Settings } from '@/types/chat'

export const DEFAULT_SETTINGS: Settings = {
  userName: '',
  personality: 'best-friend',
  customInstructions: '',
  providerMode: 'auto',
  enabled: { cloudflare: true, gemini: true },
  models: { cloudflare: '@cf/meta/llama-3.1-8b-instruct-fast', gemini: 'gemini-3.5-flash-lite' },
  memoryEnabled: true,
  voiceLang: 'auto',
  accent: 'blue',
  temperature: 0.7,
  webSearch: false,
  chatSounds: true,
  appearance: { preset: 'immersive', bubbleStyle: 'soft', conversationWidth: 'comfortable', messageSpacing: 'comfortable', chatDensity: 'comfortable', fontSize: 'medium', accentIntensity: 70, glassTransparency: 55, surfaceContrast: 60, background: 'ambient', animationIntensity: 'subtle', soundEffects: true },
}

const CONTEXT_MESSAGES = 24
type SettingsPatch = Omit<Partial<Settings>, 'appearance'> & { appearance?: Partial<AppearanceSettings> }

function newConversation(temporary = false): Conversation {
  const now = Date.now()
  return { id: crypto.randomUUID(), title: 'New chat', createdAt: now, updatedAt: now, pinned: false, temporary, messages: [] }
}

function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean || 'New chat'
}

const MEMORY_TRIGGER = /^(?:remember(?: that)?|yaad rakh(?:na|o)?|note(?: that)?)[:,]?\s+(.{4,300})$/i

export function useOmen() {
  const [ready, setReady] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Conversation>(() => newConversation())
  const [memories, setMemories] = useState<Memory[]>([])
  const [savedMoments, setSavedMoments] = useState<SavedMoment[]>([])
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS)
  const [streamingId, setStreamingId] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([db.listConversations(), db.listMemories(), db.listSavedMoments(), db.loadSettings()])
      .then(([c, m, saved, s]) => {
        if (cancelled) return
        setConversations(c)
        setMemories(m)
        setSavedMoments(saved)
        if (s) {
          const models = { ...DEFAULT_SETTINGS.models, ...s.models }
          if (['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'].includes(models.gemini)) {
            models.gemini = DEFAULT_SETTINGS.models.gemini
          }
          setSettingsState({ ...DEFAULT_SETTINGS, ...s, enabled: { ...DEFAULT_SETTINGS.enabled, ...s.enabled }, models, appearance: { ...DEFAULT_SETTINGS.appearance!, ...s.appearance } })
        }
      })
      .catch(() => toast.error('Local storage is unavailable. Chats will not be saved in this browser.'))
      .finally(() => !cancelled && setReady(true))
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.accent = settings.accent
    const appearance = settings.appearance ?? DEFAULT_SETTINGS.appearance!
    root.dataset.omenPreset = appearance.preset
  root.dataset.omenSpacing = appearance.messageSpacing
  root.dataset.omenDensity = appearance.chatDensity
  root.dataset.omenFontSize = appearance.fontSize
    root.dataset.omenBackground = appearance.background
    root.dataset.omenAnimations = appearance.animationIntensity
    root.style.setProperty('--omen-glass-opacity', String(1 - appearance.glassTransparency / 150))
    root.style.setProperty('--omen-accent-opacity', String(0.25 + appearance.accentIntensity / 150))
    root.style.setProperty('--omen-ambient-strength', `${2 + appearance.accentIntensity / 100 * 5}%`)
    root.style.setProperty('--omen-surface-contrast', String(appearance.surfaceContrast / 100))
    root.style.setProperty('--omen-chat-font-size', appearance.fontSize === 'small' ? '0.9rem' : appearance.fontSize === 'large' ? '1.12rem' : '1rem')
  }, [settings.accent, settings.appearance])

  const active = useMemo(() => conversations.find((c) => c.id === activeId) ?? draft, [conversations, activeId, draft])

  const updateSettings = useCallback((patch: SettingsPatch) => {
    setSettingsState((prev) => {
      const appearance = { ...DEFAULT_SETTINGS.appearance!, ...prev.appearance, ...patch.appearance }
      const soundEffects = patch.appearance?.soundEffects ?? patch.chatSounds ?? prev.chatSounds
      const next = { ...prev, ...patch, chatSounds: soundEffects, appearance: { ...appearance, soundEffects } }
      db.persistSettings(next).catch(() => {})
      return next
    })
  }, [])

  const writeConversation = useCallback((conversation: Conversation) => {
    if (conversation.temporary || conversation.messages.length === 0) {
      setDraft(conversation)
      return
    }
    setConversations((prev) => {
      const rest = prev.filter((c) => c.id !== conversation.id)
      return [conversation, ...rest]
    })
    setActiveId(conversation.id)
    db.saveConversation(conversation).catch(() => toast.error('Could not save this chat locally.'))
  }, [])

  const patchMessage = useCallback((conv: Conversation, messageId: string, patch: (m: ChatMessage) => ChatMessage): Conversation => {
    return { ...conv, updatedAt: Date.now(), messages: conv.messages.map((m) => (m.id === messageId ? patch(m) : m)) }
  }, [])

  const stop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const addMemory = useCallback(async (text: string, category: Memory['category'] = 'personal') => {
    if (looksSensitive(text)) {
      toast.warning('That looks sensitive, so it was not saved to memory.')
      return
    }
    const memory: Memory = { id: crypto.randomUUID(), text: text.trim(), createdAt: Date.now(), category }
    setMemories((prev) => [memory, ...prev])
    await db.saveMemory(memory)
  }, [])

  const updateMemory = useCallback(async (id: string, text: string, category?: Memory['category']) => {
    const memory = memories.find((item) => item.id === id)
    if (!memory || !text.trim()) return
    const updated = { ...memory, text: text.trim(), category }
    setMemories((prev) => prev.map((item) => item.id === id ? updated : item))
    await db.saveMemory(updated)
  }, [memories])

  const removeMemory = useCallback(async (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id))
    await db.deleteMemory(id)
  }, [])

  const clearMemories = useCallback(async () => {
    setMemories([])
    await db.clearMemories()
  }, [])

  const toggleSavedMoment = useCallback(async (message: ChatMessage, conversation: Conversation = active) => {
    const existing = savedMoments.find((item) => item.message.id === message.id)
    if (existing) {
      setSavedMoments((prev) => prev.filter((item) => item.id !== existing.id))
      await db.deleteMoment(existing.id)
      toast.success('Removed from Saved.')
      return
    }
    const saved: SavedMoment = { id: crypto.randomUUID(), conversationId: conversation.id, conversationTitle: conversation.title, message, savedAt: Date.now() }
    setSavedMoments((prev) => [saved, ...prev])
    await db.saveMoment(saved)
    toast.success('Saved for later.')
  }, [active, savedMoments])

  const removeSavedMoment = useCallback(async (id: string) => {
    setSavedMoments((prev) => prev.filter((item) => item.id !== id))
    await db.deleteMoment(id)
  }, [])

  /** Runs the model for `conv`, whose last message must be the user's. */
  const runAssistant = useCallback(
    async (base: Conversation, options: { webSearch: boolean }) => {
      const lastUser = [...base.messages].reverse().find((m) => m.role === 'user')
      if (!lastUser) return
      const assistant: ChatMessage = { id: crypto.randomUUID(), role: 'assistant', content: '', createdAt: Date.now(), status: 'streaming' }
      let conv: Conversation = { ...base, updatedAt: Date.now(), messages: [...base.messages, assistant] }
      writeConversation(conv)
      setStreamingId(assistant.id)

      const controller = new AbortController()
      abortRef.current = controller
      const language = detectLanguage(lastUser.content)

      let searchContext: string | undefined
      if (options.webSearch) {
        try {
          const { results } = await search(lastUser.content.slice(0, 280), language === 'Hindi' ? 'hi' : 'en')
          if (results.length) {
            searchContext = results.map((r, i) => `[${i + 1}] ${r.title} — ${r.url}\n${r.snippet}`).join('\n\n')
            conv = patchMessage(conv, assistant.id, (m) => ({ ...m, sources: results.map(({ title, url }) => ({ title, url })) }))
            writeConversation(conv)
          } else {
            conv = patchMessage(conv, assistant.id, (m) => ({ ...m, notes: [...(m.notes ?? []), 'Web search found no results.'] }))
          }
        } catch (error) {
          conv = patchMessage(conv, assistant.id, (m) => ({
            ...m,
            notes: [...(m.notes ?? []), `Web search unavailable: ${error instanceof Error ? error.message : 'unknown error'}`],
          }))
        }
      }

      const history = conv.messages
        .filter((m) => m.id !== assistant.id && m.status !== 'error' && (!m.detection || m.detection.status === 'done'))
        .slice(-CONTEXT_MESSAGES)
        .map((m) => ({
          role: m.role,
          content: m.detection?.result
            ? detectionContext(m.detection.result)
            : m.content + (m.attachments ? attachmentsToContext(m.attachments) : ''),
          images: m.attachments?.flatMap((a) => (a.image ? [a.image] : [])),
        }))

      const body = {
        messages: history,
        mode: settings.providerMode,
        enabled: settings.enabled,
        models: settings.models,
        temperature: settings.temperature,
        personality: settings.personality,
        customInstructions: settings.customInstructions,
        userName: settings.userName,
        languageHint: language,
        memories: settings.memoryEnabled ? relevantMemories(memories, lastUser.content) : [],
        searchContext,
      }

      let text = ''
      let frame = 0
      const flush = () => {
        frame = 0
        conv = patchMessage(conv, assistant.id, (m) => ({ ...m, content: text }))
        writeConversation(conv)
      }
      try {
        for await (const event of streamChat(body, controller.signal)) {
          if (event.type === 'meta') {
            conv = patchMessage(conv, assistant.id, (m) => ({
              ...m,
              provider: event.provider,
              model: event.model,
              fallbackFrom: event.fallbackFrom,
              notes: [...(m.notes ?? []), ...(event.notes ?? [])],
            }))
            if (event.fallbackFrom) toast.info(`Switched to ${event.provider === 'gemini' ? 'Gemini' : 'Cloudflare AI'} automatically.`)
          } else if (event.type === 'delta') {
            text += event.text
            if (!frame) frame = requestAnimationFrame(flush)
          } else if (event.type === 'error') {
            if (frame) cancelAnimationFrame(frame)
            conv = patchMessage(conv, assistant.id, (m) => ({
              ...m,
              content: text,
              status: 'error',
              error: { code: event.code, message: event.message, retryable: event.retryable },
            }))
            writeConversation(conv)
            return
          }
        }
        if (frame) cancelAnimationFrame(frame)
        conv = patchMessage(conv, assistant.id, (m) => ({ ...m, content: text, status: 'done' }))
        writeConversation(conv)
      } catch (error) {
        if (frame) cancelAnimationFrame(frame)
        const aborted = controller.signal.aborted
        const message =
          error instanceof GatewayHttpError
            ? error.message
            : aborted
              ? 'Stopped.'
              : 'Connection lost. Check your internet and try again.'
        conv = patchMessage(conv, assistant.id, (m) => ({
          ...m,
          content: text,
          status: aborted ? 'stopped' : 'error',
          error: aborted ? undefined : { code: error instanceof GatewayHttpError ? (error.code ?? 'unavailable') : 'stream_interrupted', message, retryable: true },
        }))
        writeConversation(conv)
      } finally {
        abortRef.current = null
        setStreamingId(null)
      }
    },
    [memories, patchMessage, settings, writeConversation],
  )

  const send = useCallback(
    async (text: string, attachments: Attachment[], options: { webSearch: boolean }) => {
      if (streamingId) return
      const trimmed = text.trim()
      if (!trimmed && !attachments.length) return

      const memoryMatch = trimmed.match(MEMORY_TRIGGER)
      if (memoryMatch && settings.memoryEnabled) {
        if (looksSensitive(memoryMatch[1])) {
          toast.warning('That looks sensitive (password, ID or card number), so it was not saved to memory.')
        } else {
          await addMemory(memoryMatch[1])
          toast.success('Saved to memory.')
        }
      }

      const user: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: trimmed || 'Please look at the attached file.',
        createdAt: Date.now(),
        attachments: attachments.map(({ previewUrl: _p, ...rest }) => rest),
      }
      const base = active
      const conv: Conversation = {
        ...base,
        title: base.messages.length ? base.title : titleFrom(trimmed || attachments[0]?.name || 'New chat'),
        updatedAt: Date.now(),
        messages: [...base.messages, user],
      }
      await runAssistant(conv, options)
    },
    [active, addMemory, runAssistant, settings.memoryEnabled, streamingId],
  )

  /** Fills an OMEN VISION message from local inference. Never calls the chat model. */
  const runDetection = useCallback(
    async (base: Conversation, assistantId: string, file: File) => {
      let conv = base
      setStreamingId(assistantId)
      try {
        const result = await detector.analyze(file)
        conv = patchMessage(conv, assistantId, (m) => ({
          ...m,
          content: summarize(result),
          status: 'done',
          detection: { status: 'done', imageName: file.name, result },
        }))
      } catch (error) {
        conv = patchMessage(conv, assistantId, (m) => ({
          ...m,
          content: '',
          status: 'done',
          detection: { status: 'error', imageName: file.name, error: error instanceof Error ? error.message : 'Image analysis failed.' },
        }))
      } finally {
        setStreamingId(null)
      }
      writeConversation(conv)
    },
    [patchMessage, writeConversation],
  )

  const analyzeImage = useCallback(
    async (file: File) => {
      if (streamingId) return
      const user: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: `Analyze this image with AI DETECTOR: ${file.name}`,
        createdAt: Date.now(),
        detectionRequest: true,
      }
      const assistant: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        status: 'streaming',
        detection: { status: 'analyzing', imageName: file.name },
      }
      rememberImage(user.id, file)
      rememberImage(assistant.id, file)
      const base = active
      const conv: Conversation = {
        ...base,
        title: base.messages.length ? base.title : titleFrom(`Image check: ${file.name}`),
        updatedAt: Date.now(),
        messages: [...base.messages, user, assistant],
      }
      writeConversation(conv)
      await runDetection(conv, assistant.id, file)
    },
    [active, runDetection, streamingId, writeConversation],
  )

  const retryDetection = useCallback(
    async (assistantId: string) => {
      if (streamingId) return
      const file = imageFile(assistantId)
      if (!file) {
        toast.error('Images are not stored after you leave the page. Select the image again with AI DETECTOR.')
        return
      }
      const conv = patchMessage(active, assistantId, (m) => ({ ...m, status: 'streaming', detection: { status: 'analyzing', imageName: file.name } }))
      writeConversation(conv)
      await runDetection(conv, assistantId, file)
    },
    [active, patchMessage, runDetection, streamingId, writeConversation],
  )

  const regenerate = useCallback(
    async (assistantId: string) => {
      if (streamingId) return
      const index = active.messages.findIndex((m) => m.id === assistantId)
      if (index < 0) return
      await runAssistant({ ...active, messages: active.messages.slice(0, index) }, { webSearch: settings.webSearch })
    },
    [active, runAssistant, settings.webSearch, streamingId],
  )

  const editAndResend = useCallback(
    async (userId: string, content: string) => {
      if (streamingId || !content.trim()) return
      const index = active.messages.findIndex((m) => m.id === userId)
      if (index < 0) return
      const edited = { ...active.messages[index], content: content.trim(), createdAt: Date.now() }
      await runAssistant({ ...active, messages: [...active.messages.slice(0, index), edited] }, { webSearch: settings.webSearch })
    },
    [active, runAssistant, settings.webSearch, streamingId],
  )

  const deleteMessage = useCallback((messageId: string) => {
    const updated = { ...active, updatedAt: Date.now(), messages: active.messages.filter((message) => message.id !== messageId) }
    if (activeId === null) setDraft(updated)
    else writeConversation(updated)
  }, [active, activeId, writeConversation])

  const newChat = useCallback(
    (temporary = false) => {
      stop()
      setActiveId(null)
      setDraft(newConversation(temporary))
    },
    [stop],
  )

  const selectChat = useCallback(
    (id: string) => {
      stop()
      setActiveId(id)
    },
    [stop],
  )

  const renameChat = useCallback((id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c
        const next = { ...c, title: title.trim() || c.title }
        db.saveConversation(next).catch(() => {})
        return next
      }),
    )
  }, [])

  const togglePin = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c
        const next = { ...c, pinned: !c.pinned }
        db.saveConversation(next).catch(() => {})
        return next
      }),
    )
  }, [])

  const removeChat = useCallback(
    async (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id))
      if (activeId === id) newChat()
      await db.deleteConversation(id)
    },
    [activeId, newChat],
  )

  const wipeEverything = useCallback(async () => {
    stop()
    await db.clearAllData()
    setConversations([])
    setMemories([])
    setSavedMoments([])
    setSettingsState(DEFAULT_SETTINGS)
    newChat()
  }, [newChat, stop])

  return {
    ready,
    conversations,
    active,
    activeId,
    memories,
    settings,
    streamingId,
    isStreaming: streamingId !== null,
    updateSettings,
    send,
    analyzeImage,
    retryDetection,
    stop,
    regenerate,
    editAndResend,
    deleteMessage,
    newChat,
    selectChat,
    renameChat,
    togglePin,
    removeChat,
    addMemory,
    updateMemory,
    removeMemory,
    clearMemories,
    savedMoments,
    toggleSavedMoment,
    removeSavedMoment,
    wipeEverything,
  }
}

export type OmenStore = ReturnType<typeof useOmen>
