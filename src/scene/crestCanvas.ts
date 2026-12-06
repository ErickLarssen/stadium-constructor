// Paints the club crest (core/crest.ts) on a 2D canvas: the same flat pieces as the panel preview.
// Used by the screens, the stadium sign and the crest painted in the center circle.

import { buildCrest, type Crest } from '../core/crest'

const FONT = (size: number) => `bold ${size}px system-ui, "Segoe UI", Arial, sans-serif`

/**
 * Draws the crest in the square (x, y) to (x + size, y + size) of the canvas. `outline` (optional):
 * a dark line of that width (pixels) around it first, so it stands out on a wall of the same color.
 */
export function drawCrestOnCanvas(
  ctx: CanvasRenderingContext2D,
  crest: Crest,
  colors: readonly [string, string, string],
  x: number,
  y: number,
  size: number,
  outline?: { width: number; color: string },
) {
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
