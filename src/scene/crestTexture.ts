// The club crest as a texture (on a transparent or colored background), for the scene.
// The caller disposes it.

import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Crest } from '../core/crest'
import { drawCrestOnCanvas } from './crestCanvas'

/**
 * A `width` × `height` picture: the background color (null = transparent) and the crest centered,
 * `fill` of the smaller side.
 */
export function crestTexture(
  crest: Crest | undefined,
  colors: readonly [string, string, string] | undefined,
  { width, height, background, fill, image }: { width: number; height: number; background: string | null; fill: number; image?: HTMLCanvasElement | null },
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
  }
  if (crest && colors) {
    const size = Math.min(width, height) * fill
    drawCrestOnCanvas(ctx, crest, colors, (width - size) / 2, (height - size) / 2, size, undefined, image)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
