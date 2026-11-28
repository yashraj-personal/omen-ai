import Image from 'next/image'
import { cn } from '@/lib/utils'

/** The main OMEN mascot (blue hooded figure) — used for branding, welcome screen and app icon. */
export function OmenMascot({ size = 40, className, priority, float }: { size?: number; className?: string; priority?: boolean; float?: boolean }) {
  return (
    <Image
      src="/mascot/omen-main.webp"
      alt="OMEN AI mascot"
      width={size}
      height={size}
      priority={priority}
      className={cn('select-none object-contain drop-shadow-[0_8px_30px_rgba(39,139,255,0.35)]', float && 'animate-float', className)}
      draggable={false}
    />
  )
}

/** The coding-partner mascot — shown in Coding Assistant mode. */
export function OmenCoder({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/mascot/omen-coder.webp"
      alt="OMEN coding partner"
      width={size}
      height={size}
      className={cn('select-none object-contain', className)}
      draggable={false}
    />
  )
}

/** The loader mascot, rotating like a wheel while OMEN is working. */
export function OmenWheel({ size = 28, label = 'OMEN is thinking', className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role="status" aria-label={label} className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <Image
        src="/mascot/omen-loader.webp"
        alt=""
        width={size}
        height={size}
        className="animate-wheel select-none object-contain"
        draggable={false}
      />
    </span>
  )
}
