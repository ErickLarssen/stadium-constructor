// The drawings on the skin of a catalogue facade (phase 29): bricks, stones, pixels, holes. Each is
// a rule "what color is the wall here", from which the scene paints one picture that repeats
// without a seam. They cost no triangles at all. Pure functions.

import { hash, irregularCell, noise } from './hash'
import type { PaintPattern, SkinPaint } from './types'

export interface PaintPoint {
  /** Position in the color list (a fraction = a mix of two neighbors). */
  tone: number
  /** Light and shade: 1 = the color as it is. */
  shade: number
  /** A hole: dark inside by day, shining at night. */
  hole: boolean
}

/** Drawings with holes. */
export const CUT_OUTS: readonly PaintPattern[] = ['brickLace', 'clay', 'bubbles', 'cells', 'dots', 'leaves', 'lace', 'stars', 'rain', 'barcode']

const fract = (x: number) => x - Math.floor(x)
const wrap = (i: number, n: number) => ((i % n) + n) % n
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/**
 * The drawing at (u, v), both from 0 to 1 across one copy (v up). Colors: where the drawing has
 * joints or a background, they take the first of the list and the pieces take the others.
 */
export function paintAt(paint: SkinPaint, u: number, v: number): PaintPoint {
  const n = Math.max(2, Math.round(paint.cells))
  const amount = paint.amount ?? 0.5
  const colors = paint.colors.length
  const solid = (tone: number, shade = 1): PaintPoint => ({ tone: Math.min(colors - 1, Math.max(0, tone)), shade, hole: false })
  const hole: PaintPoint = { tone: 0, shade: 0.22, hole: true }
  /** One of the colors after the first, at random. */
  const piece = (id: number, shade = 1) => solid(colors === 1 ? 0 : 1 + Math.floor(id * 0.999 * (colors - 1)), shade)
  /** Any of the colors, at random. */
  const any = (id: number, shade = 1) => solid(Math.floor(id * 0.999 * colors), shade)
  const x = u * n
  const y = v * n
  const [cx, cy] = [fract(x) - 0.5, fract(y) - 0.5]

  switch (paint.pattern) {
    case 'stripes':
      return solid(Math.floor(y) % colors)
    case 'brick':
    case 'brickLace': {
      // Bricks three times as long as they are tall, every other row moved by half.
      const rows = even(n * 3)
      const j = Math.floor(v * rows)
      const bx = x + (j % 2) * 0.5
      const i = wrap(Math.floor(bx), n)
      const [fx, fy] = [fract(bx), fract(v * rows)]
      if (fx < 0.05 || fy < 0.13) return solid(0, 0.95)
      if (paint.pattern === 'brickLace' && Math.abs(fx - 0.5) < amount / 2 && fy > 0.2) return hole
      return piece(hash(i, j, 1), 0.9 + 0.2 * hash(i, j, 2))
    }
    case 'herringbone': {
      const m = even(n)
      const [i, j] = [Math.floor(u * m), Math.floor(v * m)]
      const [fx, fy] = [fract(u * m), fract(v * m)]
      const slope = (i % 2 === 0 ? fx : 1 - fx) + fy
      if (fract(slope * 2) < 0.1 || fx < 0.03 || fx > 0.97) return solid(0, 0.95)
      // The band that leaves a cell at its top is the one that enters the next cell.
      const band = wrap(j * 2 + Math.floor((i % 2 === 0 ? -fx : fx - 1) * 2 + fy * 2), m * 2)
      return piece(hash(i, band, 3), 0.9 + 0.2 * hash(i, band, 4))
    }
    case 'stone': {
      const cell = irregularCell(x, v * Math.round(n * 1.6), n, Math.round(n * 1.6), 5)
      if (cell.border < 0.07) return solid(0, 0.9)
      return piece(cell.id, 0.86 + 0.22 * noise(x * 4, y * 4, n * 4, n * 4, 6))
    }
    case 'pixels': {
      // Dense at the bottom, sparse at the top (made to be stretched).
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const t = (j + 0.5) / n
      return hash(i, j, 7) < 1 - t ** (0.4 + amount) ? piece(hash(i, j, 8), 0.95 + 0.1 * hash(i, j, 9)) : solid(0)
    }
    case 'plates': {
      // Plates from the first color at the bottom to the last at the top, a little mixed.
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const t = (j + 0.5) / n + (hash(i, j, 10) - 0.5) * amount * 0.5
      const joint = fract(x) < 0.035 || fract(y) < 0.035
      return solid(t * (colors - 1), joint ? 0.6 : 0.96 + 0.08 * hash(i, j, 12))
    }
    case 'camo': {
      const value = noise(x, y, n, n, 13) * 0.65 + noise(x * 2, y * 2, n * 2, n * 2, 14) * 0.35
      return any(Math.min(1, Math.max(0, (value - 0.25) * 2)))
    }
    case 'tiles': {
      // Painted tiles: a rosette, and quarter circles that meet at the corners.
      if (Math.max(Math.abs(cx), Math.abs(cy)) > 0.485) return solid(0, 0.8)
      const corner = Math.hypot(0.5 - Math.abs(cx), 0.5 - Math.abs(cy))
      const r = Math.hypot(cx, cy)
      if (corner < 0.16 || r < 0.06) return solid(colors - 1)
      const petals = 0.14 + 0.12 * Math.abs(Math.cos(2 * Math.atan2(cy, cx)))
      return Math.abs(corner - 0.32) < 0.045 || r < petals ? solid(1) : solid(0)
    }
    case 'stained': {
      const cell = irregularCell(x, y, n, n, 15)
      return cell.border < 0.09 ? solid(0) : piece(cell.id, 0.9 + 0.2 * cell.distance)
    }
    case 'clay': {
      // Panels in mixed tones; some are missing.
      const j = Math.floor(y)
      const bx = x + hash(j, 0, 16)
      const i = wrap(Math.floor(bx), n)
      if (fract(bx) < 0.04 || fract(y) < 0.05) return solid(0, 0.7)
      if (hash(i, j, 17) < amount * 0.3) return hole
      return any(hash(i, j, 18), 0.92 + 0.16 * hash(i, j, 19))
    }
    case 'bubbles': {
      const rows = Math.max(2, Math.round(n * 0.8))
      const cell = irregularCell(x, v * rows, n, rows, 20)
      const radius = (0.16 + 0.34 * cell.id) * (0.6 + amount * 0.8)
      if (cell.distance < radius && cell.border > 0.1) return hole
      return solid(0, cell.distance < radius + 0.05 ? 0.8 : 1)
    }
    case 'cells': {
      const cell = irregularCell(x, y, n, n, 21)
      return cell.border > 0.1 + (1 - amount) * 0.35 ? hole : solid(0, 0.92 + 0.16 * noise(x, y, n, n, 22))
    }
    case 'dots': {
      // Round holes; stretched, they grow toward the top.
      const t = paint.stretch ? (Math.floor(y) + 0.5) / n : 1
      return Math.hypot(cx, cy) < 0.08 + 0.34 * amount * t ? hole : solid(0)
    }
    case 'leaves': {
      const m = even(n)
      const j = Math.floor(v * m)
      const bx = u * m + (j % 2) * 0.5
      const i = wrap(Math.floor(bx), m)
      const angle = (hash(i, j, 23) - 0.5) * 2.2 + (i % 2 ? 0.7 : -0.7)
      const [dx, dy] = [fract(bx) - 0.5, fract(v * m) - 0.5]
      const a = dx * Math.cos(angle) + dy * Math.sin(angle)
      const b = -dx * Math.sin(angle) + dy * Math.cos(angle)
      // A leaf: pointed at both ends, with its middle vein left solid.
      const half = (0.16 + amount * 0.14) * Math.max(0, 1 - (b / 0.47) ** 2)
      return Math.abs(a) < half && Math.abs(a) > 0.018 ? hole : solid(0)
    }
    case 'lace': {
      const r = Math.hypot(cx, cy)
      const a = Math.atan2(cy, cx)
      if (r < 0.07) return hole
      if (r > 0.12 && r < 0.2 + 0.13 * Math.abs(Math.cos(3 * a)) * (0.6 + amount)) return Math.abs(Math.sin(3 * a)) < 0.2 ? solid(0) : hole
      return Math.hypot(0.5 - Math.abs(cx), 0.5 - Math.abs(cy)) < 0.1 + amount * 0.08 ? hole : solid(0)
    }
    case 'stars': {
      const m = n * 2
      const [i, j] = [Math.floor(u * m), Math.floor(v * m)]
      if (hash(i, j, 24) > 0.25 + amount * 0.5) return solid(0)
      const r = Math.hypot(fract(u * m) - 0.3 - 0.4 * hash(i, j, 25), fract(v * m) - 0.3 - 0.4 * hash(i, j, 26))
      return r < 0.07 + 0.16 * hash(i, j, 27) ** 3 ? hole : solid(0)
    }
    case 'rain': {
      const m = n * 2
      const i = Math.floor(u * m)
      const fall = v * 3 + hash(i, 0, 28)
      const drop = 0.25 + 0.6 * hash(i, Math.floor(fall) % 3, 29) * (0.5 + amount)
      return Math.abs(fract(u * m) - 0.5) < 0.18 && fract(fall) > 0.08 && fract(fall) < drop ? hole : solid(0)
    }
    case 'barcode': {
      const m = n * 3
      const i = Math.floor(u * m)
      const open = hash(i, 1, 31) < 0.35 + amount * 0.5
      const row = fract(v * 2 + (hash(i, 2, 32) < 0.5 ? 0.5 : 0))
      return open && fract(u * m) < 0.12 + 0.7 * hash(i, 0, 30) && row > 0.05 ? hole : solid(0)
    }
  }
}
