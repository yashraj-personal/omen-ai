import type { Palette } from './types'

const FALLBACK: Palette = {
  snow: '#f9fcff',
  snowShade: '#bcd2ef',
  rim: 'rgba(120, 180, 255, 0.4)',
  carrot: '#ff9a62',
  twig: '#93a9c8',
  ink: '#071020',
  scarf: '#278bff',
  shadow: 'rgba(2, 8, 22, 0.42)',
}

/** Reads the snow palette from CSS tokens so it follows the active theme and accent color. */
export function readPalette(): Palette {
  if (typeof window === 'undefined') return FALLBACK
  const styles = getComputedStyle(document.documentElement)
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback
  return {
    snow: pick('--snow', FALLBACK.snow),
    snowShade: pick('--snow-shade', FALLBACK.snowShade),
    rim: pick('--snow-rim', FALLBACK.rim),
    carrot: pick('--snow-carrot', FALLBACK.carrot),
    twig: pick('--snow-twig', FALLBACK.twig),
    ink: pick('--snow-ink', FALLBACK.ink),
    scarf: pick('--primary', FALLBACK.scarf),
    shadow: pick('--snow-shadow', FALLBACK.shadow),
  }
}
