'use client'

import { useTheme } from 'next-themes'
import { Toaster } from 'sonner'

export function ThemedToaster() {
  const { resolvedTheme } = useTheme()
  return (
    <Toaster
      position="top-center"
      theme={resolvedTheme === 'light' ? 'light' : 'dark'}
      toastOptions={{ className: 'glass-strong !text-foreground !rounded-2xl' }}
    />
  )
}
