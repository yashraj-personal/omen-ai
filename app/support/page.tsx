import Image from 'next/image'
import Link from 'next/link'

export const metadata = {
  title: 'Support — OMEN AI',
  description: 'Get support for OMEN AI and reach its creator.',
}

export default function SupportPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <section className="glass-strong flex w-full max-w-xl flex-col items-center gap-5 rounded-3xl p-6 text-center sm:p-10">
        <Image
          src="/SUPPORT.jpg"
          alt="Illustration of a hooded character wearing a headset"
          width={730}
          height={730}
          priority
          className="size-36 rounded-2xl object-cover shadow-lg shadow-primary/15 sm:size-44"
        />
        <div>
          <p className="text-sm font-medium tracking-[0.2em] text-primary uppercase">OMEN AI</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Need a hand?</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            For questions or support, reach Yash on Instagram. Include a short description of the issue and what you were doing when it happened.
          </p>
        </div>
        <a
          href="https://instagram.com/c0deryash"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Contact Yash on Instagram
        </a>
        <p className="max-w-md text-xs leading-5 text-muted-foreground">
          This page does not submit a ticket or email your chat history. Contact Yash directly through Instagram, and avoid sharing passwords or other sensitive information.
        </p>
        <p className="text-sm text-muted-foreground">
          Enjoying OMEN AI?{' '}
          <a href="https://instagram.com/c0deryash" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Give Yash a follow
          </a>
          {' '}and help the project grow.
        </p>
        <Link href="/" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Back to OMEN AI</Link>
      </section>
    </main>
  )
}
