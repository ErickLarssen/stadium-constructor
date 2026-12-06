// Paints the club crest (core/crest.ts) on a 2D canvas: the same flat pieces as the panel preview.
// Used by every place that shows the crest. With the user's own image (phase 19, step 6), the
// image is drawn instead, as big as fits in the square, keeping its shape.

import { buildCrest, type Crest } from '../core/crest'

const FONT = (size: number) => `bold ${size}px system-ui, "Segoe UI", Arial, sans-serif`

/**
 * Draws the crest in the square (x, y) to (x + size, y + size) of the canvas. `outline` (optional):
 * a dark line of that width (pixels) around it first, so it stands out on a wall of the same color.
 * `image` (optional): the user's own picture, drawn instead of the crest.
 */
export function drawCrestOnCanvas(
  ctx: CanvasRenderingContext2D,
  crest: Crest,
  colors: readonly [string, string, string],
  x: number,
  y: number,
  size: number,
  outline?: { width: number; color: string },
  image?: (CanvasImageSource & { width: number; height: number }) | null,
) {
  if (image) {
    const scale = Math.min(size / image.width, size / image.height)
    const w = image.width * scale
    const h = image.height * scale
    ctx.drawImage(image, x + (size - w) / 2, y + (size - h) / 2, w, h)
    return
  }
  const drawing = buildCrest(crest)
  const path = (points: readonly [number, number][]) => {
    ctx.beginPath()
    points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(x + px * size, y + py * size) : ctx.lineTo(x + px * size, y + py * size)))
    ctx.closePath()
  }
  ctx.save()
  if (outline) {
    path(drawing.outline)
    ctx.strokeStyle = outline.color
    ctx.lineWidth = outline.width
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
  path(drawing.outline)
  ctx.fillStyle = colors[0]
  ctx.fill()
  for (const piece of drawing.pieces) {
    path(piece.points)
    ctx.fillStyle = colors[piece.color]
    ctx.fill()
  }
  if (drawing.text) {
    ctx.fillStyle = colors[drawing.text.color]
    ctx.font = FONT(drawing.text.size * size)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(drawing.text.value, x + drawing.text.x * size, y + drawing.text.y * size)
  }
  path(drawing.outline)
  ctx.strokeStyle = colors[drawing.border.color]
  ctx.lineWidth = drawing.border.width * size
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}
