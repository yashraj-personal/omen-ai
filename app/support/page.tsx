import Image from 'next/image'
import Link from 'next/link'
import { PwaInstall } from '@/components/omen/pwa-install'

export const metadata = {
  title: 'Contact — OMEN AI',
  description: 'Email Yash for help with the site, or install it on your phone.',
}

export default function SupportPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10 sm:py-12">
      <section className="glass-strong flex w-full max-w-xl flex-col items-center gap-6 rounded-3xl p-6 text-center sm:p-10">
        <Image
          src="/SUPPORT.jpg"
          alt="OMEN AI character illustration"
          width={730}
          height={730}
          priority
          className="size-28 rounded-2xl object-cover shadow-lg shadow-primary/15 sm:size-36"
        />
        <div>
          <p className="text-sm font-medium tracking-[0.2em] text-primary uppercase">A personal project by Yash</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Contact me</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Need help, found a bug, or have a suggestion? Email me and include a short description of what happened and which phone or browser you were using.
          </p>
        </div>
        <a
          href="mailto:yashcreatestech@gmail.com?subject=OMEN%20AI%20support"
          className="rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Email Yash
        </a>
        <p className="text-sm text-muted-foreground">
          <a href="mailto:yashcreatestech@gmail.com" className="underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            yashcreatestech@gmail.com
          </a>
        </p>
        <p className="max-w-md text-xs leading-5 text-muted-foreground">
          This opens your email app. Nothing is sent until you choose to send it, and your chat history is not attached automatically. Please do not email passwords or payment details.
        </p>
        <PwaInstall />
        <p className="text-sm text-muted-foreground">
          If you liked the site, please follow me on{' '}
          <a href="https://instagram.com/c0deryash" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Instagram @c0deryash
          </a>.
        </p>
        <Link href="/" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Back to the site</Link>
      </section>
    </main>
  )
}
