export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      data-ambient-background
      className="pointer-events-none fixed inset-0 -z-10 bg-background"
      style={{ backgroundImage: 'radial-gradient(ellipse at 50% 0%, color-mix(in oklab, var(--glow) var(--omen-ambient-strength, 5%), transparent), transparent 68%)' }}
    />
  )
}
