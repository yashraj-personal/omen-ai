import { describe, expect, it } from 'vitest'
import type { Memory } from '../types/chat'
import { looksSensitive, relevantMemories } from '../lib/memory'

const memories: Memory[] = [
  { id: 'tone', text: 'Prefers concise explanations and a gentle tone', createdAt: 3, category: 'communication' },
  { id: 'work', text: 'Building a React application with TypeScript', createdAt: 2, category: 'personal' },
  { id: 'hobby', text: 'Enjoys hiking trails', createdAt: 1, category: 'interests' },
]

describe('memory helpers', () => {
  it('returns only memories with meaningful overlap and ranks the closest match first', () => {
    expect(relevantMemories(memories, 'Please keep this explanation concise and gentle')).toEqual([memories[0].text])
  })

  it('returns no memories for an unrelated query or a query containing only stop words', () => {
    expect(relevantMemories(memories, 'What is the weather like?')).toEqual([])
    expect(relevantMemories(memories, 'the and for')).toEqual([])
  })

  it('flags sensitive content before it can be stored automatically', () => {
    expect(looksSensitive('My password is secret123')).toBe(true)
    expect(looksSensitive('I prefer concise answers')).toBe(false)
  })
})
