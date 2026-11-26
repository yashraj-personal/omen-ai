import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Conversation, Memory, SavedMoment, Settings } from '@/types/chat'

interface OmenDB extends DBSchema {
  conversations: { key: string; value: Conversation; indexes: { updatedAt: number } }
  memories: { key: string; value: Memory }
  settings: { key: string; value: Settings }
  savedMoments: { key: string; value: SavedMoment; indexes: { savedAt: number } }
}

let dbPromise: Promise<IDBPDatabase<OmenDB>> | null = null

function db() {
  dbPromise ??= openDB<OmenDB>('omen-ai', 2, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        const conversations = database.createObjectStore('conversations', { keyPath: 'id' })
        conversations.createIndex('updatedAt', 'updatedAt')
        database.createObjectStore('memories', { keyPath: 'id' })
        database.createObjectStore('settings')
      }
      if (oldVersion < 2) {
        const savedMoments = database.createObjectStore('savedMoments', { keyPath: 'id' })
        savedMoments.createIndex('savedAt', 'savedAt')
      }
    },
  })
  return dbPromise
}

export async function listConversations() {
  const all = await (await db()).getAllFromIndex('conversations', 'updatedAt')
  return all.reverse()
}

export async function saveConversation(conversation: Conversation) {
  if (conversation.temporary) return
  await (await db()).put('conversations', conversation)
}

export async function deleteConversation(id: string) {
  await (await db()).delete('conversations', id)
}

export async function listMemories() {
  return (await (await db()).getAll('memories')).sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveMemory(memory: Memory) {
  await (await db()).put('memories', memory)
}

export async function deleteMemory(id: string) {
  await (await db()).delete('memories', id)
}

export async function clearMemories() {
  await (await db()).clear('memories')
}

export async function listSavedMoments() {
  return (await (await db()).getAllFromIndex('savedMoments', 'savedAt')).reverse()
}

export async function saveMoment(moment: SavedMoment) {
  await (await db()).put('savedMoments', moment)
}

export async function deleteMoment(id: string) {
  await (await db()).delete('savedMoments', id)
}

export async function loadSettings() {
  return (await db()).get('settings', 'main')
}

export async function persistSettings(settings: Settings) {
  await (await db()).put('settings', settings, 'main')
}

export async function clearAllData() {
  const database = await db()
  await Promise.all([database.clear('conversations'), database.clear('memories'), database.clear('savedMoments'), database.clear('settings')])
}

export async function exportAllData() {
  const database = await db()
  return {
    app: 'OMEN AI',
    exportedAt: new Date().toISOString(),
    conversations: await database.getAll('conversations'),
    memories: await database.getAll('memories'),
    savedMoments: await database.getAll('savedMoments'),
    settings: await database.get('settings', 'main'),
  }
}
