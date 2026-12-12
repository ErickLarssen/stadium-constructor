// The colors of a catalogue design: from a tone ("main, a bit darker") to a hex color. Pure functions.

import type { Tone } from './types'

export interface Palette {
  main: string
  accent: string
  primary: string
  secondary: string
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** A color between two hex colors (t = 0 the first, 1 the second). */
export function mixHex(a: string, b: string, t: number): string {
  const from = channels(a)
  const to = channels(b)
  return `#${from.map((c, i) => Math.round(c + (to[i] - c) * t).toString(16).padStart(2, '0')).join('')}`
}

/** The hex color of a tone. */
export function toneHex(tone: Tone, palette: Palette): string {
  if (Array.isArray(tone)) {
    const [name, amount] = tone
    return mixHex(palette[name], amount > 0 ? '#ffffff' : '#000000', Math.min(1, Math.abs(amount)))
  }
  return tone.startsWith('#') ? tone : palette[tone as keyof Palette]
}
