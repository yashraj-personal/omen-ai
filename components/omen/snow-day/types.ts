export interface Palette {
  snow: string
  snowShade: string
  rim: string
  carrot: string
  twig: string
  ink: string
  scarf: string
  shadow: string
}

/** A single falling snowflake. */
export interface Flake {
  x: number
  y: number
  r: number
  vy: number
  swayPhase: number
  swaySpeed: number
  swayAmp: number
  alpha: number
  windFactor: number
}

/** A short-lived snow poof or sparkle. */
export interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
  maxLife: number
  gravity: number
  spin: number
  kind: 'puff' | 'spark'
}

/** A snowball resting on or tumbling through the scene. */
export interface LooseBall {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  r: number
  rot: number
  friction: number
  resting: boolean
  auto: boolean
  /** True only for snowballs thrown by the visitor, so debris never chain-collapses the scene. */
  fromPlayer: boolean
}

export interface Snowman {
  id: number
  /** Horizontal position as a fraction of the snowbank width, so it follows the composer. */
  fx: number
  x: number
  scale: number
  seed: number
  /** Number of balls currently stacked (0-3). */
  balls: number
  /** Seconds since the base ball landed. Negative while the first snowball is rolling in. */
  age: number
  /** Auto-built snowmen follow a scripted build timeline until the player touches them. */
  auto: boolean
  rollDuration: number
  rollFromFx: number
  /** Age at which each ball appeared, used for the drop/squash animation. */
  ballBorn: number[]
  /** Age at which the face, arms and scarf start appearing. Negative means not dressed yet. */
  dressStart: number
  wobble: number
  wobbleV: number
  blink: number
  blinkAt: number
  nextBlink: number
  rot: number
  completed: boolean
}

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}
