// Seat colors (phase 11): one color per seat, for the InstancedMesh "instanceColor".
// Pure functions: no React, no three.js.
//
// Which color a seat gets, from the strongest choice to the weakest:
//   1. a tribuna de honra seat: the tribune color (default: club secondary color)
//   2. the section's own color (section.seatColor): the whole section in that color
//   3. the tier pattern (tier.seatPattern): rows, blocks, mosaic, vertical or diagonal stripes
//   4. the tier color (tier.seatColor)
//   5. the club seat color
// The pattern uses the "address" of each seat (row, block, column; see SeatTags in seatLayout.ts),
// so it lines up across the sections of a tier.

import type { SeatTags } from './seatLayout'
import type { SeatPattern } from './spec'

/** Everything that decides the colors of the seats of one section. */
export interface SeatPaint {
  /** The plain color of the section: its own, or the tier's, or the club's. */
  base: string
  /** The tier pattern; ignored when the section has its own color. */
  pattern?: SeatPattern
  /** Whether the section has its own color (then the pattern is not used). */
  ownColor: boolean
  /** Color of the tribuna de honra seats. */
  tribune: string
  /** Mixes the mosaic differently in each section (e.g. from the section id). */
  seed: string
}

/** Turns "#rrggbb" into [r, g, b] from 0 to 1, in the linear color space three.js draws with. */
export function hexToLinear(hex: string): [number, number, number] {
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255
    // sRGB -> linear (the same conversion three.js applies to a material color).
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return [channel(1), channel(3), channel(5)]
}

/** A number from a text (FNV-1a hash): the same text always gives the same number. */
export function hashText(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** A well-mixed number from a few integers (the same input always gives the same number). */
function mix(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return h >>> 0
}

/**
 * Which color of the pattern (0, 1 or 2) a seat gets. `lane`: the seat's place across the rows,
 * lined up from row to row (SeatTags.lane); the stripes use it.
 */
export function patternIndex(pattern: SeatPattern, row: number, block: number, column: number, seed: number, lane = column): number {
  const count = pattern.colors.length
  if (pattern.kind === 'rows') return Math.floor(row / pattern.band) % count
  if (pattern.kind === 'blocks') return block % count
  if (pattern.kind === 'columns') return Math.floor(lane / pattern.band) % count
  if (pattern.kind === 'diagonal') return Math.floor((lane + row) / pattern.band) % count
  return mix(seed, row, column) % count
}

/** The color of every seat of a group: r, g, b per seat (linear, from 0 to 1). */
export function seatColors(tags: SeatTags, paint: SeatPaint): Float32Array {
  const count = tags.row.length
  const colors = new Float32Array(count * 3)
  const base = hexToLinear(paint.base)
  const tribune = hexToLinear(paint.tribune)
  const pattern = paint.ownColor ? undefined : paint.pattern
  const palette = pattern?.colors.map(hexToLinear)
  const seed = hashText(paint.seed)
  for (let i = 0; i < count; i++) {
    let color = base
    if (tags.tribune[i]) color = tribune
    else if (pattern && palette) color = palette[patternIndex(pattern, tags.row[i], tags.block[i], tags.column[i], seed, tags.lane[i])]
    colors.set(color, i * 3)
  }
  return colors
}
