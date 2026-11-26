import type { Memory } from '@/types/chat'

const STOP = new Set('the a an is are to of and or in on for with my me i you it this that be was what how ka ki ke hai hain ko se main mai'.split(' '))

function tokens(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length > 2 && !STOP.has(t))
}

/** Rank saved memories by keyword overlap with the current message. */
export function relevantMemories(memories: Memory[], query: string, limit = 6) {
  if (memories.length <= limit) return memories.map((m) => m.text)
  const q = new Set(tokens(query))
  return memories
    .map((m) => ({ m, score: tokens(m.text).filter((t) => q.has(t)).length + 0.01 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ m }) => m.text)
}

/** Patterns that look like secrets or highly sensitive data — never saved silently. */
const SENSITIVE = [/\b\d{12}\b/, /\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/, /password|passcode|otp|cvv|pin\b|aadhaar|pan card/i, /sk-[a-z0-9]{10,}/i]

export function looksSensitive(text: string) {
  return SENSITIVE.some((re) => re.test(text))
}
