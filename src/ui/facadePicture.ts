// The small pictures of the facade gallery (phase 29): a flat piece of wall, 26 × 14 m, built by the
// same engines as the scene and drawn with the 2D canvas, seen a little from the side. No 3D here.

import { buildDesign } from '../core/catalog/buildFacade'
import { paintAt } from '../core/catalog/paint'
import { colorRamp } from '../core/catalog/paintPicture'
import { pieceShape } from '../core/catalog/shapes'
import { makeRun } from '../core/catalog/skinRun'
import { type Palette, toneHex } from '../core/catalog/tones'
import type { FacadeDesign } from '../core/catalog/types'

const WIDTH = 26
const HEIGHT = 14
/** Pixels per meter. */
const SCALE = 8
/** Where one meter outward goes on the picture. */
const SIDE = 0.3
const RISE = 0.22
const LIGHT = [0.45, 0.6, 0.66]

export const PICTURE_WIDTH = WIDTH * SCALE
export const PICTURE_HEIGHT = HEIGHT * SCALE

const css = (rgb: readonly number[], shade: number) => `rgb(${rgb.map((c) => Math.round(Math.min(255, c * shade))).join()})`
const lit = (x: number, y: number, z: number) => 0.5 + 0.62 * Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2])

/** Draws a design; returns the picture as a data URL. */
export function facadePicture(design: FacadeDesign, palette: Palette): string {
  const canvas = document.createElement('canvas')
  canvas.width = PICTURE_WIDTH
  canvas.height = PICTURE_HEIGHT
  const ctx = canvas.getContext('2d')!
  // The wall goes past the edges of the picture, so they show no ends. The profile is left out: it is flat here.
  const run = makeRun([[-4, 0, 0], [WIDTH + 4, 0, 0]], [HEIGHT], 0, false)
  const { skin, layers } = buildDesign(design, [run])
  const px = (x: number, z: number) => (x + z * SIDE) * SCALE
  const py = (y: number, z: number) => (HEIGHT - y - z * RISE) * SCALE
  const triangle = (p: ArrayLike<number>, o: number, color: string) => {
    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(px(p[o], p[o + 2]), py(p[o + 1], p[o + 2]))
    ctx.lineTo(px(p[o + 3], p[o + 5]), py(p[o + 4], p[o + 5]))
    ctx.lineTo(px(p[o + 6], p[o + 8]), py(p[o + 7], p[o + 8]))
    ctx.fill()
    ctx.stroke()
  }
  ctx.lineWidth = 0.6

  const { paint, relief } = design.skin
  if (paint) {
    const ramp = colorRamp(paint.colors.map((tone) => toneHex(tone, palette)))
    const image = ctx.createImageData(canvas.width, canvas.height)
    for (let j = 0; j < canvas.height; j++) {
      for (let i = 0; i < canvas.width; i++) {
        const y = (canvas.height - j - 0.5) / SCALE
        const u = (i + 0.5) / SCALE / paint.tile
        const v = paint.stretch ? y / HEIGHT : y / paint.tile
        const point = paintAt(paint, u - Math.floor(u), Math.min(0.9999, v - Math.floor(paint.stretch ? 0 : v)))
        const color = ramp(point.tone)
        const k = (j * canvas.width + i) * 4
        for (let c = 0; c < 3; c++) image.data[k + c] = Math.min(255, color[c] * point.shade)
        image.data[k + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  } else {
    const color = colorRamp([toneHex(design.skin.color, palette)])(0)
    ctx.fillStyle = css(color, 0.9)
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (relief) {
      const { positions: p, normals: n } = skin
      for (let o = 0; o < p.length; o += 9) if (Math.abs(n[o + 1]) < 0.95) triangle(p, o, css(color, lit(n[o], n[o + 1], n[o + 2])))
    }
  }

  for (const { layer, pieces } of layers) {
    const ramp = colorRamp(layer.colors.map((tone) => toneHex(tone, palette)))
    const shape = pieceShape(pieces.shape)
    const m = pieces.matrices
    // From the wall outward, and from the top down (lower pieces overlap the ones above).
    const order = Array.from(pieces.tones, (_, i) => i).sort((a, b) => m[a * 16 + 14] - m[b * 16 + 14] || m[b * 16 + 13] - m[a * 16 + 13] || m[a * 16 + 12] - m[b * 16 + 12])
    const p = new Float32Array(9)
    ctx.globalAlpha = layer.opacity ?? 1
    for (const i of order) {
      const o = i * 16
      const color = ramp(pieces.tones[i])
      const scales = [0, 4, 8].map((c) => m[o + c] ** 2 + m[o + c + 1] ** 2 + m[o + c + 2] ** 2)
      for (let t = 0; t < shape.positions.length; t += 9) {
        for (let k = 0; k < 9; k += 3) {
          for (let c = 0; c < 3; c++) p[k + c] = m[o + c] * shape.positions[t + k] + m[o + 4 + c] * shape.positions[t + k + 1] + m[o + 8 + c] * shape.positions[t + k + 2] + m[o + 12 + c]
        }
        const n = [0, 1, 2].map((c) => [0, 4, 8].reduce((sum, axis, a) => sum + (m[o + axis + c] * shape.normals[t + a]) / scales[a], 0))
        const size = Math.hypot(n[0], n[1], n[2]) || 1
        // Faces turned away from the viewer (who looks along -z, a little from the right and above).
        if (n[2] + n[0] * SIDE + n[1] * RISE <= 0) continue
        triangle(p, 0, css(color, lit(n[0] / size, n[1] / size, n[2] / size) * pieces.shades[i]))
      }
    }
    ctx.globalAlpha = 1
  }
  return canvas.toDataURL('image/webp', 0.85)
}
