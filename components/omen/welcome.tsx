'use client'

import { BookOpen, Code2, Heart, Lightbulb } from 'lucide-react'
import { motion } from 'motion/react'
import { OmenCoder, OmenMascot } from './mascot'

const SUGGESTIONS = [
  { icon: Heart, title: 'Aaj mera mood off hai', subtitle: 'Bas baat karni hai, yaar', prompt: 'Yaar aaj mera mood thoda off hai, kuch baat karein?' },
  { icon: BookOpen, title: 'Explain like a teacher', subtitle: 'Photosynthesis, step by step', prompt: 'Explain photosynthesis step by step like a friendly teacher, then quiz me with 3 questions.' },
  { icon: Code2, title: 'Help me code', subtitle: 'Debounce in TypeScript', prompt: 'Write a typed debounce function in TypeScript and explain how it works.' },
  { icon: Lightbulb, title: 'Plan my week', subtitle: 'Study + gym + rest', prompt: 'Help me plan a balanced week with study time, gym and enough rest.' },
]

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function Welcome({ name, coding, onPick, children }: { name: string; coding: boolean; onPick: (prompt: string) => void; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-4 py-8 sm:py-12">
      <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="relative mb-4">
        <div aria-hidden="true" className="absolute inset-0 -z-10 scale-125 rounded-full bg-primary/25 blur-3xl" />
        {coding ? <OmenCoder size={150} className="animate-float" /> : <OmenMascot size={150} priority float />}
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }} className="text-center">
        <p className="mb-1 text-sm font-medium tracking-[0.2em] text-primary uppercase">OMEN AI</p>
        <h1 className="text-gradient text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {greeting()}{name ? `, ${name}` : ''}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-pretty text-muted-foreground">
          Ask in English, हिंदी, or Hinglish. Your chat history is saved in this browser; prompts are sent to the selected AI service to generate replies.
        </p>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.5 }} className="mt-8 w-full">
        {children}
      </motion.div>

      <ul className="mt-5 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map((s, i) => (
          <motion.li key={s.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.06 }}>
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
