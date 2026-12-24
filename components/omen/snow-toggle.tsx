'use client'

import { Snowflake } from 'lucide-react'
import { cn } from '@/lib/utils'

export function SnowToggle({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  const label = enabled ? 'Turn snow theme off' : 'Turn snow theme on'

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={enabled}
      title={label}
      onClick={() => onChange(!enabled)}
      className={cn(
        'glass-control flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-accent',
        enabled ? 'text-primary hover:text-primary' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <Snowflake className="size-4" aria-hidden="true" />
    </button>
  )
}
