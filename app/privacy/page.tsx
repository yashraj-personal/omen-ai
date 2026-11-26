import Link from 'next/link'

export const metadata = {
  title: 'Privacy Policy — OMEN AI',
  description: 'How OMEN AI handles chat data, settings, and usage.',
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 py-10 sm:px-8 sm:py-16">
      <Link href="/" className="mb-8 w-fit text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Back to OMEN AI</Link>
      <article className="glass-strong rounded-3xl p-6 sm:p-10">
        <p className="text-sm font-medium tracking-[0.2em] text-primary uppercase">OMEN AI</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: November 2026</p>

        <div className="mt-8 flex flex-col gap-6 text-sm leading-7 text-muted-foreground">
          <section>
            <h2 className="text-base font-semibold text-foreground">Data stored on your device</h2>
            <p className="mt-2">Your conversations, memories, profile settings, and preferences are stored in this browser on your device. They are not synced to an OMEN account or server. Clearing this browser&apos;s site data can remove them; use the in-app export feature to keep a backup.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">When you use AI features</h2>
            <p className="mt-2">When you send a message, its content and any attachments you include are sent to the AI gateway configured for this app so it can generate a response. The gateway may route a request to the configured AI provider. Avoid sending sensitive information you would not want processed by those services.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Search, voice, and preferences</h2>
            <p className="mt-2">If you enable web search, your search query is sent to the configured search provider. Voice input uses your browser&apos;s speech-recognition feature. Your selected theme is saved in browser storage so it can be remembered on this device.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Analytics and security</h2>
            <p className="mt-2">The production deployment may use Vercel Analytics to collect basic usage measurements. If configured by the site operator, Cloudflare Turnstile may be used for abuse prevention. The AI gateway also applies rate limits and may process technical request information needed to provide the service.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Your choices and questions</h2>
            <p className="mt-2">You can delete local conversations and memories from Settings, or export your data there first. For questions about this policy, visit the <Link href="/support" className="text-primary underline underline-offset-4 hover:text-foreground">Support page</Link>.</p>
          </section>
        </div>
      </article>
    </main>
  )
}
