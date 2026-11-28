import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearAllData, deleteMemory, listConversations, listMemories, listSavedMoments, saveConversation, saveMemory, saveMoment } from '../lib/db'
import type { ChatMessage, Conversation, Memory, SavedMoment } from '../types/chat'

beforeEach(async () => {
  await clearAllData()
})

describe('local IndexedDB storage', () => {
  it('persists memories and removes them by id', async () => {
    const memory: Memory = { id: 'memory-1', text: 'Prefers short explanations', createdAt: 10, category: 'communication' }
    await saveMemory(memory)
    expect(await listMemories()).toEqual([memory])

    await deleteMemory(memory.id)
    expect(await listMemories()).toEqual([])
  })

  it('keeps saved moments in newest-first order with their conversation context', async () => {
    const message: ChatMessage = { id: 'answer-1', role: 'assistant', content: 'A useful answer', createdAt: 10, status: 'done' }
    const older: SavedMoment = { id: 'saved-old', conversationId: 'chat-1', conversationTitle: 'A conversation', message, savedAt: 20 }
    const newer: SavedMoment = { ...older, id: 'saved-new', savedAt: 30 }
    await saveMoment(older)
    await saveMoment(newer)

    expect(await listSavedMoments()).toEqual([newer, older])
  })

  it('does not persist temporary conversations', async () => {
    const temporary: Conversation = {
      id: 'temporary-1',
      title: 'Temporary chat',
      createdAt: 10,
      updatedAt: 10,
      messages: [],
      pinned: false,
      temporary: true,
    }
    await saveConversation(temporary)

    expect(await listConversations()).toEqual([])
  })
})
