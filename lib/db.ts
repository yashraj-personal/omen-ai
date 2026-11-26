import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Conversation, Memory, Settings } from '@/types/chat'

interface OmenDB extends DBSchema {
  conversations: { key: string; value: Conversation; indexes: { updatedAt: number } }
  memories: { key: string; value: Memory }
  settings: { key: string; value: Settings }
}

let dbPromise: Promise<IDBPDatabase<OmenDB>> | null = null

function db() {
  dbPromise ??= openDB<OmenDB>('omen-ai', 1, {
    upgrade(database) {
      const conversations = database.createObjectStore('conversations', { keyPath: 'id' })
      conversations.createIndex('updatedAt', 'updatedAt')
      database.createObjectStore('memories', { keyPath: 'id' })
      database.createObjectStore('settings')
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

export async function loadSettings() {
  return (await db()).get('settings', 'main')
}

export async function persistSettings(settings: Settings) {
  await (await db()).put('settings', settings, 'main')
}

export async function clearAllData() {
  const database = await db()
  await Promise.all([database.clear('conversations'), database.clear('memories'), database.clear('settings')])
}

export async function exportAllData() {
  const database = await db()
  return {
    app: 'OMEN AI',
    exportedAt: new Date().toISOString(),
    conversations: await database.getAll('conversations'),
    memories: await database.getAll('memories'),
    settings: await database.get('settings', 'main'),
  }
}
