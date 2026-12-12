// The picture of a drawing (phase 29): paint.ts evaluated over a square grid, then colored. The
// shapes are computed once per drawing; changing a color only colors them again. Pure functions.

import { CUT_OUTS, paintAt } from './paint'
import { mixHex, type Palette, toneHex } from './tones'
import type { FacadeSkinLook, SkinPaint } from './types'

const shapes = new Map<string, { tones: Float32Array; shades: Float32Array; holes: Uint8Array }>()
const MAX_KEPT = 12

function paintShape(paint: SkinPaint, size: number) {
  const key = JSON.stringify([paint.pattern, paint.cells, paint.amount, paint.stretch, paint.colors.length, size])
  let shape = shapes.get(key)
  if (shape) return shape
  shape = { tones: new Float32Array(size * size), shades: new Float32Array(size * size), holes: new Uint8Array(size * size) }
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const point = paintAt(paint, (i + 0.5) / size, (j + 0.5) / size)
      const k = j * size + i
      shape.tones[k] = point.tone
      shape.shades[k] = point.shade
      shape.holes[k] = point.hole ? 1 : 0
    }
  }
  if (shapes.size >= MAX_KEPT) shapes.delete(shapes.keys().next().value!)
  shapes.set(key, shape)
  return shape
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** 33 steps between neighbors of a color list: the color at a fraction of it is looked up, not mixed each time. */
export function colorRamp(hexes: readonly string[]): (tone: number) => number[] {
  const steps = 32
  const table = hexes.slice(0, -1).flatMap((hex, i) => Array.from({ length: steps }, (_, k) => rgb(mixHex(hex, hexes[i + 1], k / steps))))
  table.push(rgb(hexes[hexes.length - 1]))
  return (tone) => table[Math.min(table.length - 1, Math.max(0, Math.round(tone * steps)))]
}

export interface PaintPicture {
  size: number
  /** RGBA, the first row at the bottom of the drawing. */
  color: Uint8Array
  /** What shines at night: the holes in the accent color, or the whole drawing when it has none. */
  light: Uint8Array
}

/** The color picture and the night picture of a painted skin. */
export function paintPicture(look: FacadeSkinLook & { paint: SkinPaint }, palette: Palette, size: number): PaintPicture {
  const shape = paintShape(look.paint, size)
  const ramp = colorRamp(look.paint.colors.map((tone) => toneHex(tone, palette)))
  const accent = rgb(palette.accent)
  const cutOut = CUT_OUTS.includes(look.paint.pattern)
  const color = new Uint8Array(size * size * 4)
  const light = new Uint8Array(size * size * 4)
  for (let k = 0; k < size * size; k++) {
    const base = ramp(shape.tones[k])
    for (let c = 0; c < 3; c++) {
      color[k * 4 + c] = Math.min(255, base[c] * shape.shades[k])
      light[k * 4 + c] = shape.holes[k] ? accent[c] : cutOut ? 0 : color[k * 4 + c]
    }
    color[k * 4 + 3] = light[k * 4 + 3] = 255
  }
  return { size, color, light }
}
