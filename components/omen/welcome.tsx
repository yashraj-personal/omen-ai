'use client'

import { BookOpen, Code2, Heart, Lightbulb, MessageCircle, RefreshCw, Snowflake } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { OmenCoder, OmenMascot } from './mascot'
import { useSnowDay } from './snow-day/snow-day'

const SUGGESTIONS = [
  { icon: Heart, title: "Let's talk", subtitle: 'I’m here for whatever’s on your mind', prompt: 'Yaar, let’s talk. I have something on my mind.' },
  { icon: BookOpen, title: 'Tell me something interesting', subtitle: 'A little thing worth knowing', prompt: 'Tell me something interesting I probably don’t know.' },
  { icon: Code2, title: 'Help me think through something', subtitle: 'Untangle an idea together', prompt: 'Help me think through something. Ask me a few questions first.' },
  { icon: Lightbulb, title: 'Let’s brainstorm', subtitle: 'Turn a spark into an idea', prompt: 'Let’s brainstorm. I want to explore a few creative ideas.' },
  { icon: MessageCircle, title: 'I’m bored', subtitle: 'Find something fun to do', prompt: 'I’m bored. Can you suggest something fun we could talk about?' },
  { icon: BookOpen, title: 'What can I learn today?', subtitle: 'Explore a curious new topic', prompt: 'What’s something fun to learn today?' },
  { icon: Lightbulb, title: 'Tell me a random fact', subtitle: 'Surprise me with something true', prompt: 'Tell me a random fact, then explain why it’s interesting.' },
  { icon: Heart, title: 'I have something to ask', subtitle: 'Start wherever feels right', prompt: 'I have something to ask you.' },
]

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function Welcome({ name, coding, onPick, children, conversations, onSelectConversation }: { name: string; coding: boolean; onPick: (prompt: string) => void; children: React.ReactNode; conversations: { id: string; title: string; updatedAt: number; messages: unknown[] }[]; onSelectConversation: (id: string) => void }) {
  const { active: snowDay } = useSnowDay()
  const [suggestionOffset, setSuggestionOffset] = useState(0)
  const visibleSuggestions = Array.from({ length: 4 }, (_, index) => SUGGESTIONS[(suggestionOffset + index) % SUGGESTIONS.length])

  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="mb-4">
        {coding ? <OmenCoder size={112} /> : <OmenMascot size={112} priority />}
      </div>
      <motion.div data-omen-motion initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }} className="text-center">
        <p className="mb-2 text-xs font-medium tracking-[0.18em] text-primary uppercase">A little space for you</p>
        <h1 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
          {snowDay ? (
            <span className="inline-flex items-center justify-center gap-2 sm:gap-2.5">
              <Snowflake aria-hidden="true" strokeWidth={2.25} className="snow-greeting-icon size-6 shrink-0 text-primary sm:size-7" />
              <span>Snow day{name ? `, ${name}` : ''}?</span>
            </span>
          ) : (
            <>
              {greeting()}
              {name ? `, ${name}` : ''}
            </>
          )}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-pretty text-sm text-muted-foreground">
          {snowDay
            ? 'It’s snowing outside — scoop some snow, build a snowman, and tell me what’s on your mind.'
            : 'Good to see you. What’s on your mind? Talk naturally in English, हिंदी or Hinglish — I’m listening.'}
        </p>
      </motion.div>

      <motion.div data-omen-motion initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.5 }} className="mt-8 w-full">
        {children}
      </motion.div>

      {conversations.length > 0 && <section className="mt-7 w-full" aria-label="Recent conversations"><div className="mb-2 flex items-center justify-between"><h2 className="text-xs font-medium tracking-wide text-muted-foreground">PICK UP WHERE YOU LEFT OFF</h2><MessageCircle className="size-3.5 text-muted-foreground" aria-hidden="true" /></div><ul className="flex flex-col divide-y divide-border/50">{conversations.slice(0, 3).map((conversation) => <li key={conversation.id}><button type="button" onClick={() => onSelectConversation(conversation.id)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-sm transition-colors hover:bg-accent/50"><span className="truncate">{conversation.title}</span><span className="shrink-0 text-xs text-muted-foreground">{new Date(conversation.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></button></li>)}</ul></section>}

      <div className="mt-5 mb-2 flex w-full items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">A few ideas, if you need them</p>
        <button type="button" onClick={() => setSuggestionOffset((current) => (current + 4) % SUGGESTIONS.length)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" aria-label="More conversation starters">
          <RefreshCw className="size-3.5" /> More ideas
        </button>
      </div>
      <ul className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        {visibleSuggestions.map((s, i) => (
          <motion.li data-omen-motion key={s.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.06 }}>
            <button
              type="button"
              onClick={() => onPick(s.prompt)}
              className="glass group flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <s.icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{s.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{s.subtitle}</span>
              </span>
            </button>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}
