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
            <h2 className="text-base font-semibold text-foreground">About this site</h2>
            <p className="mt-2">This is a personal AI chat site built by Yash. You can use it without signing up or creating an account.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">What stays in your browser</h2>
            <p className="mt-2">Saved conversations, memories, profile details, and settings are kept in browser storage on your device. They are not synced to an account. Temporary chats are not saved as regular conversation history. Clearing this site&apos;s browser data can permanently remove your saved chats and settings.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Information processed to answer you</h2>
            <p className="mt-2">When you send a chat message, OMEN&apos;s application server receives the conversation context needed to generate a reply. This can include your message, earlier messages in that conversation, any attachment you chose to send, and enabled personalization details such as saved memories or custom instructions. The server passes this information to the AI provider configured for the deployment, such as Cloudflare Workers AI or Gemini. Those providers process the request under their own privacy and retention terms. Do not submit information you are not comfortable sharing with the selected provider.</p>
            <p className="mt-2">The site does not automatically email your chats, prompts, or attachments to Yash. If you choose to contact him, your email app sends only the message you write; chat history is not attached.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Search and voice</h2>
            <p className="mt-2">When web search is enabled, the search query is sent to the search provider configured for the deployment. Voice input uses your browser&apos;s speech-recognition feature; availability and processing are controlled by your browser and its provider.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Hosting, analytics, and security</h2>
            <p className="mt-2">The app is hosted on Vercel. The production deployment uses Vercel Analytics for basic site-usage measurements; chat content is not intentionally sent to Analytics. The deployment may use Cloudflare Turnstile for abuse prevention when configured. The AI gateway applies rate limits and processes technical request information needed to operate and secure the service. These infrastructure providers may process logs and metadata under their own policies.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Retention and your choices</h2>
            <p className="mt-2">Local conversations remain in this browser until you delete them in Settings or clear the browser&apos;s site data. You can export conversations and memories from the app before deleting them. Requests sent to AI and search providers are subject to those providers&apos; retention policies; OMEN does not control their retention.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Children and policy changes</h2>
            <p className="mt-2">OMEN AI is not designed to collect personal information from children. This policy may be updated as the app changes; the latest revision date will appear above.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-foreground">Contact</h2>
            <p className="mt-2">For privacy questions, email Yash at <a href="mailto:yashcreatestech@gmail.com" className="text-primary underline underline-offset-4 hover:text-foreground">yashcreatestech@gmail.com</a> or visit the <Link href="/support" className="text-primary underline underline-offset-4 hover:text-foreground">Contact page</Link>. Email opens in your mail app; your chat history is not attached automatically.</p>
          </section>
        </div>
      </article>
    </main>
  )
}
