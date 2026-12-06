// The picture on the video screens (phase 15), drawn by the browser on a canvas: the score
// with a running clock, the stadium name, or the club crest. No fonts or images are downloaded.
// The crest is the club's own (phase 19, crestCanvas.ts) or, without one, a provisional shield in
// the club colors with its initials.

import type { Crest } from '../core/crest'
import { clubAbbreviation, formatClock } from '../core/screens'
import { drawCrestOnCanvas } from './crestCanvas'

export const PICTURE_WIDTH = 1024
export const PICTURE_HEIGHT = 576

export interface PictureInfo {
  stadiumName: string
  clubName: string
  primary: string
  secondary: string
  /** The club crest and its three colors (phase 19); without it, the provisional shield. */
  crest?: Crest
  crestColors?: [string, string, string]
  /** The user's own image (phase 19, step 6), drawn instead of the crest. */
  crestImage?: HTMLCanvasElement | null
}

const FONT = (size: number) => `bold ${size}px system-ui, "Segoe UI", Arial, sans-serif`

/** Writes a line of text centered at (x, y), shrunk to fit `maxWidth`. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, maxWidth: number) {
  ctx.font = FONT(size)
  const width = ctx.measureText(text).width
  if (width > maxWidth) ctx.font = FONT((size * maxWidth) / width)
  ctx.fillText(text, x, y)
}

/** A shield: flat top, straight sides, pointed bottom. */
function shieldPath(ctx: CanvasRenderingContext2D, cx: number, top: number, w: number, h: number) {
  ctx.beginPath()
  ctx.moveTo(cx - w / 2, top)
  ctx.lineTo(cx + w / 2, top)
  ctx.lineTo(cx + w / 2, top + h * 0.55)
  ctx.quadraticCurveTo(cx + w / 2, top + h * 0.85, cx, top + h)
  ctx.quadraticCurveTo(cx - w / 2, top + h * 0.85, cx - w / 2, top + h * 0.55)
  ctx.closePath()
}

/** The crest, `h` tall, centered on cx: the club's own, or the provisional shield (club colors, a stripe, the initials). */
export function drawCrest(ctx: CanvasRenderingContext2D, info: PictureInfo, cx: number, top: number, h: number) {
  if (info.crest && info.crestColors) {
    drawCrestOnCanvas(ctx, info.crest, info.crestColors, cx - h / 2, top, h, undefined, info.crestImage)
    return
  }
  const w = h * 0.8
  shieldPath(ctx, cx, top, w, h)
  ctx.fillStyle = info.primary
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = info.secondary
  ctx.fillRect(cx - w / 2, top + h * 0.12, w, h * 0.14)
  ctx.restore()
  shieldPath(ctx, cx, top, w, h)
  ctx.lineWidth = h * 0.04
  ctx.strokeStyle = info.secondary
  ctx.stroke()
  ctx.fillStyle = info.secondary
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  fitText(ctx, clubAbbreviation(info.clubName), cx, top + h * 0.52, h * 0.3, w * 0.75)
}

/** Draws one page of the screen. `seconds` = time on the game clock. */
export function drawPicture(ctx: CanvasRenderingContext2D, page: 'score' | 'name' | 'crest', info: PictureInfo, seconds: number) {
  const W = PICTURE_WIDTH
  const H = PICTURE_HEIGHT
  ctx.fillStyle = '#0b0d12'
  ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (page === 'score') {
    // Band in the club colors on top, teams and score in the middle, clock below.
    ctx.fillStyle = info.primary
    ctx.fillRect(0, 0, W, H * 0.16)
    ctx.fillStyle = info.secondary
    ctx.fillRect(0, H * 0.16, W, H * 0.02)
    ctx.fillStyle = '#ffffff'
    fitText(ctx, info.stadiumName, W / 2, H * 0.08, H * 0.09, W * 0.9)
    fitText(ctx, clubAbbreviation(info.clubName), W * 0.2, H * 0.48, H * 0.2, W * 0.3)
    fitText(ctx, 'VIS', W * 0.8, H * 0.48, H * 0.2, W * 0.3)
    ctx.fillStyle = '#ffd23f'
    fitText(ctx, '0 × 0', W / 2, H * 0.48, H * 0.26, W * 0.35)
    ctx.fillStyle = '#ffffff'
    fitText(ctx, formatClock(seconds), W / 2, H * 0.8, H * 0.14, W * 0.4)
  } else if (page === 'name') {
    const gradient = ctx.createLinearGradient(0, 0, 0, H)
    gradient.addColorStop(0, info.primary)
    gradient.addColorStop(1, '#0b0d12')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ffffff'
    fitText(ctx, info.stadiumName, W / 2, H * 0.42, H * 0.2, W * 0.9)
    ctx.fillStyle = info.secondary
    fitText(ctx, info.clubName, W / 2, H * 0.66, H * 0.09, W * 0.85)
  } else {
    drawCrest(ctx, info, W / 2, H * 0.1, H * 0.65)
    ctx.fillStyle = '#ffffff'
    fitText(ctx, info.clubName, W / 2, H * 0.88, H * 0.08, W * 0.85)
  }
  // A faint grid of LED pixels.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)'
  for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1, H)
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1)
}

/** The LED ring is long and low: its own picture, RING_PICTURE_WIDTH × RING_PICTURE_HEIGHT (8:1). */
export const RING_PICTURE_WIDTH = 2048
export const RING_PICTURE_HEIGHT = 256

/** One page of the LED ring: the score in one line, the stadium name, or the crest with the club name. */
export function drawRingPicture(ctx: CanvasRenderingContext2D, page: 'score' | 'name' | 'crest', info: PictureInfo, seconds: number) {
  const W = RING_PICTURE_WIDTH
  const H = RING_PICTURE_HEIGHT
  ctx.fillStyle = '#0b0d12'
  ctx.fillRect(0, 0, W, H)
  // Thin bands in the club colors, top and bottom.
  ctx.fillStyle = info.primary
  ctx.fillRect(0, 0, W, H * 0.08)
  ctx.fillRect(0, H * 0.92, W, H * 0.08)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (page === 'score') {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, clubAbbreviation(info.clubName), W * 0.2, H / 2, H * 0.55, W * 0.2)
    fitText(ctx, 'VIS', W * 0.6, H / 2, H * 0.55, W * 0.2)
    ctx.fillStyle = '#ffd23f'
    fitText(ctx, '0 × 0', W * 0.4, H / 2, H * 0.6, W * 0.18)
    ctx.fillStyle = '#ffffff'
    fitText(ctx, formatClock(seconds), W * 0.84, H / 2, H * 0.5, W * 0.2)
  } else if (page === 'name') {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, info.stadiumName, W / 2, H / 2, H * 0.6, W * 0.9)
  } else {
    drawCrest(ctx, info, W * 0.12, H * 0.12, H * 0.76)
    drawCrest(ctx, info, W * 0.88, H * 0.12, H * 0.76)
    ctx.fillStyle = info.secondary
    fitText(ctx, info.clubName, W / 2, H / 2, H * 0.5, W * 0.65)
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)'
  for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1, H)
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1)
}
