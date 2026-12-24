'use client'

import { ArrowDown, Ghost, Menu, PanelLeftClose, PanelLeftOpen, SquarePen } from 'lucide-react'
import { ThemeToggle } from '@/components/omen/theme-toggle'
import { ModeSwitcher } from '@/components/omen/mode-switcher'
import { SnowToggle } from '@/components/omen/snow-toggle'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useOmen } from '@/hooks/use-omen'
import { cn } from '@/lib/utils'
import { AmbientBackground } from './ambient-background'
import { Composer } from './composer'
import { OmenMascot, OmenWheel } from './mascot'
import { MessageItem } from './message'
import { SettingsDialog } from './settings-dialog'
import { Sidebar } from './sidebar'
import { SnowPile, Snowfall } from './snow'
import { TurnstileGate } from './turnstile-gate'
import { Welcome } from './welcome'
import { PersonalLibrary } from './personal-library'

export function ChatApp() {
  const store = useOmen()
  const { active, settings, isStreaming } = store
  const [mobileNav, setMobileNav] = useState(false)
  const [desktopNav, setDesktopNav] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [currentView, setCurrentView] = useState<'chat' | 'memory' | 'saved'>('chat')
  const appearance = settings.appearance!
  const conversationWidth = { narrow: 'max-w-2xl', comfortable: 'max-w-3xl', wide: 'max-w-5xl' }[appearance.conversationWidth]
  const messageSpacing = { compact: 'gap-3', comfortable: 'gap-5', relaxed: 'gap-7' }[appearance.messageSpacing]
  const densityPadding = { compact: 'py-3', comfortable: 'py-4', spacious: 'py-6' }[appearance.chatDensity]
  const composerDensity = { compact: 'pt-1', comfortable: 'pt-2', spacious: 'pt-4' }[appearance.chatDensity]
  const [prefill, setPrefill] = useState<{ text: string; nonce: number }>()
  const [atBottom, setAtBottom] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const replySoundState = useRef<{ chatId: string; messageId: string; status?: string } | null>(null)
  const hasObservedInitialReply = useRef(false)

  const playSound = useCallback((name: string) => {
    if (!settings.chatSounds) return
    const audio = new Audio(`/sounds/${encodeURIComponent(name)}`)
    void audio.play().catch(() => {})
  }, [settings.chatSounds])

  const startNewChat = (temporary = false) => {
    if (active.messages.length > 0) playSound('WHEN CHAT ENDS.mp3')
    playSound('WE WE ENTER A CHAT.mp3')
    store.newChat(temporary)
  }

  const selectChat = (id: string) => {
    if (id === store.activeId) {
      closeNav()
      return
    }
    if (active.messages.length > 0) playSound('WHEN CHAT ENDS.mp3')
    playSound('WE WE ENTER A CHAT.mp3')
    store.selectChat(id)
  }

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior })
  }, [])

  const lastContent = active.messages.at(-1)?.content
  useEffect(() => {
    if (atBottom) scrollToBottom('auto')
  }, [lastContent, active.messages.length, atBottom, scrollToBottom])

  useEffect(() => {
    if (!store.ready) return
    const lastMessage = active.messages.at(-1)
    const current = { chatId: active.id, messageId: lastMessage?.id ?? '', status: lastMessage?.status }
    const previous = replySoundState.current

    if (!hasObservedInitialReply.current) {
      hasObservedInitialReply.current = true
    } else if (
      previous?.chatId === current.chatId &&
      previous.messageId === current.messageId &&
      previous.status === 'streaming' &&
      current.status === 'done'
    ) {
      playSound('EVERYTIME WE CHAT WHEN HIS REPLY COMES.mp3')
    }

    replySoundState.current = current
  }, [active.id, active.messages, playSound, store.ready])

  useEffect(() => {
    setAtBottom(true)
    requestAnimationFrame(() => scrollToBottom('auto'))
  }, [active.id, scrollToBottom])

  const closeNav = () => setMobileNav(false)

  const sidebar = (
    <Sidebar
      conversations={store.conversations}
      activeId={store.activeId}
      userName={settings.userName}
      profilePhoto={settings.profilePhoto}
      onNew={() => { setCurrentView('chat'); startNewChat(); closeNav() }}
      onTemporary={() => { setCurrentView('chat'); startNewChat(true); closeNav() }}
      onSelect={(id) => { setCurrentView('chat'); selectChat(id) }}
      onRename={store.renameChat}
      onPin={store.togglePin}
      onDelete={store.removeChat}
      onSettings={() => { setSettingsOpen(true); closeNav() }}
      onOpenMemory={() => { setCurrentView('memory'); closeNav() }}
      onOpenSaved={() => { setCurrentView('saved'); closeNav() }}
      currentView={currentView}
    />
  )

  const composer = (large?: boolean) => (
    <Composer
      large={large}
      prefill={prefill}
      settings={settings}
      isStreaming={isStreaming}
      onStop={store.stop}
      onToggleSearch={() => store.updateSettings({ webSearch: !settings.webSearch })}
      onSend={(text, attachments) => {
        setAtBottom(true)
        store.send(text, attachments, { webSearch: settings.webSearch })
      }}
    />
  )

  if (!store.ready) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4">
        <AmbientBackground />
        <OmenWheel size={88} label="Loading OMEN AI" />
        <p className="text-sm tracking-[0.25em] text-muted-foreground uppercase">Loading OMEN</p>
      </div>
    )
  }

  const empty = active.messages.length === 0

  return (
    <MotionConfig reducedMotion={appearance.animationIntensity === 'subtle' ? 'user' : 'always'} transition={appearance.animationIntensity === 'off' ? { duration: 0 } : undefined}>
    <div className="flex h-dvh overflow-hidden">
      <AmbientBackground />
      <TurnstileGate />

      <AnimatePresence initial={false}>
        {desktopNav && (
          <motion.aside data-omen-motion
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 288, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="glass-sidebar hidden shrink-0 overflow-hidden border-r border-sidebar-border md:block"
          >
            <div className="h-full w-72">{sidebar}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="left" showCloseButton={false} className="glass-sidebar w-[86vw] max-w-80 border-sidebar-border p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>

      <main className="relative flex min-w-0 flex-1 flex-col">
        {currentView === 'chat' && <Snowfall active={settings.snowEnabled && !isStreaming} />}
        <header className="pt-safe z-10 flex shrink-0 items-center gap-2 px-3 py-2 md:px-4">
          <button type="button" onClick={() => setMobileNav(true)} aria-label="Open menu" className="glass-control flex size-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground md:hidden">
            <Menu className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => setDesktopNav((v) => !v)}
            aria-label={desktopNav ? 'Hide sidebar' : 'Show sidebar'}
            className="glass-control hidden size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground md:flex"
          >
            {desktopNav ? <PanelLeftClose className="size-5" /> : <PanelLeftOpen className="size-5" />}
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 md:justify-start">
            <OmenMascot size={26} className="md:hidden" />
            <h2 className="truncate text-sm font-medium">{currentView === 'memory' ? 'Things OMEN Remembers' : currentView === 'saved' ? 'Saved' : empty ? 'OMEN AI' : active.title}</h2>
            {currentView === 'chat' && active.temporary && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs text-muted-foreground"><Ghost className="size-3" /> Temporary</span>
            )}
          </div>
          <ModeSwitcher value={settings.personality} onChange={(personality) => store.updateSettings({ personality })} />
          <SnowToggle enabled={settings.snowEnabled} onChange={(snowEnabled) => store.updateSettings({ snowEnabled })} />
          <ThemeToggle />
          <button type="button" onClick={() => startNewChat()} aria-label="New chat" className="glass-control flex size-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground">
            <SquarePen className="size-5" />
          </button>
        </header>

        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget
            setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
          }}
          className="scrollbar-thin relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
        >
          {currentView !== 'chat' ? (
            <PersonalLibrary
              store={store}
              view={currentView}
              onOpenConversation={(id) => { setCurrentView('chat'); selectChat(id) }}
            />
          ) : empty ? (
            <Welcome name={settings.userName} coding={settings.personality === 'coding'} onPick={(text) => setPrefill({ text, nonce: Date.now() })} conversations={store.conversations} onSelectConversation={selectChat} snowing={settings.snowEnabled && !isStreaming} snowEnabled={settings.snowEnabled}>
              {composer(true)}
            </Welcome>
          ) : (
            <div className={`mx-auto flex w-full ${conversationWidth} flex-col ${messageSpacing} px-3 ${densityPadding} sm:px-4`} data-bubble-style={appearance.bubbleStyle}>
              {active.messages.map((m, i) => (
                <MessageItem
                  key={m.id}
                  message={m}
                  isLast={i === active.messages.length - 1}
                  disabled={isStreaming}
                  onRegenerate={store.regenerate}
                  onEdit={store.editAndResend}
                  onDelete={store.deleteMessage}
                  onBookmark={(message) => store.toggleSavedMoment(message, active)}
                  isBookmarked={store.savedMoments.some((saved) => saved.message.id === m.id)}
                  bubbleStyle={appearance.bubbleStyle}
                />
              ))}
            </div>
          )}
        </div>

        {currentView === 'chat' && !empty && (
          <div className={cn('pb-safe relative shrink-0 px-3 sm:px-4', composerDensity)}>
            <AnimatePresence>
              {!atBottom && (
                <motion.button data-omen-motion
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  type="button"
                  onClick={() => { setAtBottom(true); scrollToBottom() }}
                  aria-label="Scroll to bottom"
                  className="glass-strong absolute -top-12 z-20 left-1/2 flex size-9 -translate-x-1/2 items-center justify-center rounded-full text-foreground"
                >
                  <ArrowDown className="size-4" />
                </motion.button>
              )}
            </AnimatePresence>
            <div className={cn('mx-auto w-full max-w-3xl')}>
              <SnowPile active={settings.snowEnabled && !isStreaming}>{composer()}</SnowPile>
            </div>
            <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-muted-foreground">OMEN can make mistakes. Check important info.</p>
          </div>
        )}
      </main>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} store={store} />
    </div>
    </MotionConfig>
  )
}
