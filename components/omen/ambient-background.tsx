const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53) % 100,
  delay: (i * 1.7) % 14,
  duration: 14 + ((i * 7) % 12),
  size: 1 + (i % 3),
}))

export function AmbientBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      <div
        className="animate-aurora absolute -top-1/3 left-1/2 h-[80vh] w-[120vw] -translate-x-1/2 rounded-full opacity-60 blur-3xl dark:opacity-70"
        style={{ background: 'radial-gradient(closest-side, color-mix(in oklab, var(--glow) 28%, transparent), transparent)' }}
      />
      <div
        className="animate-aurora absolute -bottom-1/3 -right-1/4 h-[70vh] w-[70vw] rounded-full opacity-40 blur-3xl [animation-delay:-9s]"
        style={{ background: 'radial-gradient(closest-side, color-mix(in oklab, var(--cyan) 22%, transparent), transparent)' }}
      />
      <div
        className="absolute inset-0 opacity-[0.07] dark:opacity-[0.09]"
        style={{
          backgroundImage: 'linear-gradient(var(--glow) 1px, transparent 1px), linear-gradient(90deg, var(--glow) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'radial-gradient(ellipse at 50% 0%, black 20%, transparent 70%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 20%, transparent 70%)',
        }}
      />
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className="absolute bottom-0 rounded-full bg-cyan/70"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            animation: `omen-drift ${p.duration}s linear ${p.delay}s infinite`,
            boxShadow: '0 0 8px var(--cyan)',
          }}
        />
      ))}
    </div>
  )
}
