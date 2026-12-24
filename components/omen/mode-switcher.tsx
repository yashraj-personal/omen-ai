'use client'

import { BookOpen, Briefcase, Check, Code2, Heart, Sparkles, type LucideIcon } from 'lucide-react'
import type { PersonalityId } from '@/lib/gateway/persona'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const MODES: { id: PersonalityId; label: string; description: string; icon: LucideIcon }[] = [
  { id: 'best-friend', label: 'Friendly', description: 'Warm and conversational', icon: Heart },
  { id: 'professional', label: 'Professional', description: 'Concise and polished', icon: Briefcase },
  { id: 'study', label: 'Study Assistant', description: 'Step-by-step teaching', icon: BookOpen },
  { id: 'coding', label: 'Coding Assistant', description: 'Pair-programming help', icon: Code2 },
  { id: 'custom', label: 'Custom', description: 'Your own instructions', icon: Sparkles },
]

export function ModeSwitcher({ value, onChange }: { value: PersonalityId; onChange: (value: PersonalityId) => void }) {
  const selected = MODES.find((mode) => mode.id === value) ?? MODES[0]
  const SelectedIcon = selected.icon

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Assistant mode: ${selected.label}`}
        title={`Assistant mode: ${selected.label}`}
        className="glass-control flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground data-[popup-open]:bg-accent data-[popup-open]:text-foreground"
      >
        <SelectedIcon className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 glass-strong">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1.5">Assistant mode</DropdownMenuLabel>
          {MODES.map((mode) => {
            const Icon = mode.icon
            const selected = mode.id === value
            return (
              <DropdownMenuItem
                key={mode.id}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onChange(mode.id)}
                className="min-h-11 items-center gap-2 rounded-lg px-2.5 py-2"
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm">{mode.label}</span>
                  <span className="block text-xs text-muted-foreground">{mode.description}</span>
                </span>
                {selected && <Check className="ml-auto size-4 shrink-0 text-primary" aria-hidden="true" />}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
