'use client'

import { useEffect, useState } from 'react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function PwaInstall() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches
    const appleStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    setIsInstalled(standalone || appleStandalone)

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    const handleInstalled = () => {
      setIsInstalled(true)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  async function installApp() {
    if (!installPrompt) return
    const prompt = installPrompt
    setInstallPrompt(null)
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') setIsInstalled(true)
  }

  return (
    <section aria-labelledby="install-app-title" className="w-full rounded-2xl border border-border/70 bg-background/40 p-4 text-left">
      <h2 id="install-app-title" className="text-sm font-semibold text-foreground">Use it like an app</h2>
      {isInstalled ? (
        <p role="status" className="mt-2 text-xs leading-5 text-muted-foreground">The site is already installed on this device.</p>
      ) : (
        <>
          {installPrompt && (
            <button
              type="button"
              onClick={installApp}
              className="mt-3 w-full rounded-xl bg-secondary px-4 py-2.5 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Install OMEN AI
            </button>
          )}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            On Android, choose Install app from your browser menu. On iPhone or iPad, tap Share, then Add to Home Screen. An internet connection is needed for AI replies.
          </p>
        </>
      )}
    </section>
  )
}
