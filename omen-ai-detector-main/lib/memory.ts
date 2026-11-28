import type { Memory } from '@/types/chat'

const STOP = new Set('the a an is are to of and or in on for with my me i you it this that be was what how ka ki ke hai hain ko se main mai'.split(' '))

function tokens(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length > 2 && !STOP.has(t))
}

/** Rank saved memories by keyword overlap with the current message. */
export function relevantMemories(memories: Memory[], query: string, limit = 6) {
  const queryTokens = new Set(tokens(query))
  if (!queryTokens.size || limit <= 0) return []

  return memories
    .map((memory) => ({ memory, score: tokens(memory.text).filter((token) => queryTokens.has(token)).length }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ memory }) => memory.text)
}

/** Patterns that look like secrets or highly sensitive data — never saved silently. */
const SENSITIVE = [/\b\d{12}\b/, /\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/, /password|passcode|otp|cvv|pin\b|aadhaar|pan card/i, /sk-[a-z0-9]{10,}/i]

export function looksSensitive(text: string) {
  return SENSITIVE.some((re) => re.test(text))
}
