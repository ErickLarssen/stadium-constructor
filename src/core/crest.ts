// The club crest (phase 19): from the crest block of the spec to a list of flat shapes. Pure
// functions: no React, no three.js, no canvas. Every place that shows the crest (the panel preview,
// the center circle, the screens, the seat mosaic) draws this same list.
//
// Frame: a 1 × 1 square, x to the right, y DOWN (as in a canvas or an SVG), (0, 0) top left.
//
//   ┌───────────┐  outline (shape) filled with color 1
//   │ ┃ ┃ ┃ ┃ ┃ │  pattern pieces (color 2), cut to the outline
//   │    ★      │  symbol (color 3), in the upper part when there are initials
//   │   ABC     │  initials (color 3), drawn by whoever renders (the browser's own font)
//   ╰─────┬─────╯  border: the outline again, stroked in color 3
//
// All pieces are CONVEX polygons (a star is a pentagon plus five points), so cutting the pattern
// to the outline is a simple convex clip, and the tests can check that everything is inside.

import { END_OFFSET, RUNOFF_MARGIN } from './adBoards'
import { LINE_WIDTH } from './constants'
import { GOAL_WIDTH } from './goalGeometry'
import type { StadiumSpec } from './spec'

export type Crest = NonNullable<StadiumSpec['crest']>
export type CrestShapeName = Crest['shape']
export type CrestPattern = Crest['pattern']
export type CrestSymbol = Crest['symbol']

export type Point = [number, number]

/** The dark third color used when the crest has no colors of its own. */
export const CREST_DARK = '#1b1f2a'
/** Width of the border line (frame units). */
export const CREST_BORDER = 0.035
/** Width of a character of the initials, as a fraction of its size (bold sans serif, a safe guess). */
export const CHAR_WIDTH = 0.66

/** A crest made for a new club: classic shield, plain, its initials, no symbol. */
export function defaultCrest(clubName: string): Crest {
  return { shape: 'shield', pattern: 'plain', initials: initialsOf(clubName), symbol: 'none' }
}

/** Up to 3 initials of a name: the first letter of each word that is not a small word ("de", "da"...). */
export function initialsOf(name: string): string {
  const small = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])
  const words = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 0 && !small.has(word.toLowerCase()))
  return words
    .map((word) => word[0].toUpperCase())
    .join('')
    .slice(0, 3)
}

/** Maximum number of initials. */
export const MAX_INITIALS = 4

/** What someone typed, as valid initials: accents out, capitals, only letters and digits, at most 4. */
export function cleanInitials(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, MAX_INITIALS)
}

/** The three colors of a crest: background, pattern, details (border, symbol, initials). */
export function crestColors(crest: Crest, club: StadiumSpec['meta']['colors']): [string, string, string] {
  return crest.colors ?? [club.primary, club.secondary, CREST_DARK]
}

/** Which of the three colors a piece uses: 0 background, 1 pattern, 2 details. */
export type ColorIndex = 0 | 1 | 2

export interface CrestPolygon {
  points: Point[]
  color: ColorIndex
}

export interface CrestText {
  value: string
  /** Center of the text. */
  x: number
  y: number
  /** Font size (frame units). */
  size: number
  color: ColorIndex
}

export interface CrestDrawing {
  /** The outline: filled with color 0, and stroked with color 2 (border) at the end. */
  outline: Point[]
  /** Pattern pieces (already cut to the outline), then the symbol pieces, in drawing order. */
  pieces: CrestPolygon[]
  text: CrestText | null
  border: { width: number; color: ColorIndex }
}

/** Points along a circle (or an arc), counterclockwise in math terms (clockwise on screen, y down). */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })
}

/** The outline of each shape (convex), in the frame. */
export function crestOutline(shape: CrestShapeName): Point[] {
  switch (shape) {
    case 'shield': {
      // Flat top, straight sides down to the middle, then two arcs meeting at the point (0.5, 0.97).
      // Each arc is a circle through the side at y = 0.5 and the point, centered on y = 0.5.
      const cx = (0.5 ** 2 + 0.47 ** 2 - 0.08 ** 2) / (2 * (0.5 - 0.08))
      const r = cx - 0.08
      const end = Math.atan2(0.47, 0.5 - cx)
      const right = arc(1 - cx, 0.5, r, r, 0, Math.PI - end, 16)
      const left = arc(cx, 0.5, r, r, end, Math.PI, 16)
      return [[0.08, 0.05], [0.92, 0.05], ...right, ...left.slice(1)]
    }
    case 'round':
      return arc(0.5, 0.5, 0.46, 0.46, 0, 2 * Math.PI, 48).slice(0, 48)
    case 'triangle':
      return [
        [0.05, 0.06],
        [0.95, 0.06],
        [0.5, 0.96],
      ]
    case 'diamond':
      return [
        [0.5, 0.03],
        [0.97, 0.5],
        [0.5, 0.97],
        [0.03, 0.5],
      ]
    case 'square':
      return [
        [0.08, 0.06],
        [0.92, 0.06],
        [0.92, 0.94],
        [0.08, 0.94],
      ]
  }
}

const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]

/** The pattern pieces before cutting (convex, covering more than the frame where needed). */
export function patternPieces(pattern: CrestPattern): Point[][] {
  switch (pattern) {
    case 'plain':
      return []
    case 'stripes':
      // Five equal vertical stripes: the 2nd and 4th in the pattern color.
      return [rect(0.2, -0.1, 0.4, 1.1), rect(0.6, -0.1, 0.8, 1.1)]
    case 'halves':
      return [rect(0.5, -0.1, 1.1, 1.1)]
    case 'diagonal':
      // A band from the top left corner to the bottom right one.
      return [
        [
          [-0.1, -0.1],
          [0.15, -0.1],
          [1.1, 0.85],
          [1.1, 1.1],
          [0.85, 1.1],
          [-0.1, 0.15],
        ],
      ]
    case 'cross':
      return [rect(0.42, -0.1, 0.58, 1.1), rect(-0.1, 0.36, 1.1, 0.52)]
  }
}

/** Signed area (positive = clockwise on screen, y down). */
function area(points: readonly Point[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i]
    const [bx, by] = points[(i + 1) % points.length]
    sum += ax * by - bx * ay
  }
  return sum / 2
}

/** The part of a convex polygon inside another convex polygon (Sutherland–Hodgman). */
export function clipConvex(subject: readonly Point[], clip: readonly Point[]): Point[] {
  const sign = area(clip) >= 0 ? 1 : -1
  let out: Point[] = [...subject]
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const a = clip[i]
    const b = clip[(i + 1) % clip.length]
    // Inside = on the same side of a->b as the rest of the clip polygon.
    const side = (p: Point) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
    const input = out
    out = []
    for (let j = 0; j < input.length; j++) {
      const p = input[j]
      const q = input[(j + 1) % input.length]
      const sp = side(p)
      const sq = side(q)
      if (sp >= 0) out.push(p)
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq)
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
  }
  return Math.abs(area(out)) > 1e-9 ? out : []
}

/** Whether a point is inside a convex polygon (edges count as inside). */
export function insideConvex(point: Point, polygon: readonly Point[]): boolean {
  const sign = area(polygon) >= 0 ? 1 : -1
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    if (sign * ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])) < -1e-9) return false
  }
  return true
}

/**
 * The pieces of a symbol in a box of size 1 centered at (0, 0) (y down), each with its color:
 * the symbol color (2) and, for some details, the background color (0).
 */
export function symbolPieces(symbol: CrestSymbol): CrestPolygon[] {
  const piece = (points: Point[], color: ColorIndex = 2): CrestPolygon => ({ points, color })
  switch (symbol) {
    case 'none':
      return []
    case 'star': {
      // A pentagon in the middle and a triangle on each of its sides.
      const outer = 0.5
      const inner = outer * 0.382
      const at = (k: number, r: number): Point => {
        const a = -Math.PI / 2 + (k * Math.PI) / 5
        return [r * Math.cos(a), r * Math.sin(a) + 0.04]
      }
      const pentagon = [0, 2, 4, 6, 8].map((k) => at(k + 1, inner))
      const points = [0, 2, 4, 6, 8].map((k) => piece([at(k - 1, inner), at(k, outer), at(k + 1, inner)]))
      return [piece(pentagon), ...points]
    }
    case 'ball': {
      // A ball in the detail color with a pentagon patch in the background color.
      const patch = Array.from({ length: 5 }, (_, k): Point => {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5
        return [0.17 * Math.cos(a), 0.17 * Math.sin(a)]
      })
      return [piece(arc(0, 0, 0.46, 0.46, 0, 2 * Math.PI, 32).slice(0, 32)), piece(patch, 0)]
    }
    case 'crown':
      // A band and three points (the middle one taller).
      return [
        piece(rect(-0.42, 0.12, 0.42, 0.36)),
        piece([
          [-0.42, 0.12],
          [-0.42, -0.24],
          [-0.14, 0.12],
        ]),
        piece([
          [-0.2, 0.12],
          [0, -0.4],
          [0.2, 0.12],
        ]),
        piece([
          [0.14, 0.12],
          [0.42, -0.24],
          [0.42, 0.12],
        ]),
      ]
    case 'bolt':
      // A lightning bolt: two slanted pieces meeting in the middle.
      return [
        piece([
          [0.08, -0.48],
          [0.26, -0.48],
          [0.08, -0.04],
          [-0.22, 0.04],
        ]),
        piece([
          [0.22, -0.04],
          [-0.08, 0.04],
          [-0.26, 0.48],
        ]),
      ]
    case 'anchor':
      return [
        // Ring at the top, shaft, crossbar, then the curved arm with a fluke at each end.
        piece(arc(0, -0.37, 0.1, 0.1, 0, 2 * Math.PI, 16).slice(0, 16)),
        piece(rect(-0.05, -0.28, 0.05, 0.4)),
        piece(rect(-0.26, -0.2, 0.26, -0.12)),
        piece(rect(-0.32, 0.3, 0.32, 0.4)),
        piece([
          [-0.32, 0.4],
          [-0.44, 0.14],
          [-0.24, 0.3],
        ]),
        piece([
          [0.32, 0.4],
          [0.24, 0.3],
          [0.44, 0.14],
        ]),
      ]
    case 'bird':
      // A bird seen from the front, wings open: body, head and two wings.
      return [
        piece(arc(0, 0.08, 0.1, 0.26, 0, 2 * Math.PI, 20).slice(0, 20)),
        piece(arc(0, -0.27, 0.08, 0.08, 0, 2 * Math.PI, 12).slice(0, 12)),
        piece([
          [-0.08, -0.02],
          [-0.48, -0.3],
          [-0.38, 0.06],
          [-0.08, 0.16],
        ]),
        piece([
          [0.08, -0.02],
          [0.08, 0.16],
          [0.38, 0.06],
          [0.48, -0.3],
        ]),
      ]
  }
}

/** Where the content (symbol and initials) goes in each shape: its center and scale. */
const CONTENT: Record<CrestShapeName, { y: number; scale: number }> = {
  shield: { y: 0.46, scale: 1 },
  round: { y: 0.5, scale: 0.95 },
  triangle: { y: 0.34, scale: 0.62 },
  diamond: { y: 0.5, scale: 0.68 },
  square: { y: 0.5, scale: 1 },
}

/** Font size of the initials for their length (longer = smaller, so they fit). */
function textSize(length: number): number {
  return length <= 2 ? 0.26 : length === 3 ? 0.2 : 0.155
}

/** The whole crest as flat pieces, ready to draw. */
export function buildCrest(crest: Crest): CrestDrawing {
  const outline = crestOutline(crest.shape)
  const pieces: CrestPolygon[] = []
  for (const pattern of patternPieces(crest.pattern)) {
    const cut = clipConvex(pattern, outline)
    if (cut.length > 0) pieces.push({ points: cut, color: 1 })
  }
  const { y, scale } = CONTENT[crest.shape]
  const initials = crest.initials
  const symbol = symbolPieces(crest.symbol)
  // Both: the symbol above, the initials below. One of them: centered and bigger.
  const both = symbol.length > 0 && initials.length > 0
  const symbolSize = (both ? 0.3 : 0.5) * scale
  const symbolY = both ? y - 0.17 * scale : y
  for (const part of symbol) {
    pieces.push({ color: part.color, points: part.points.map(([px, py]) => [0.5 + px * symbolSize, symbolY + py * symbolSize]) })
  }
  const text: CrestText | null =
    initials.length === 0
      ? null
      : { value: initials, x: 0.5, y: both ? y + 0.19 * scale : y, size: textSize(initials.length) * scale * (both ? 1 : 1.35), color: 2 }
  return { outline, pieces, text, border: { width: CREST_BORDER, color: 2 } }
}

/** The box the initials take (estimated with CHAR_WIDTH): [left, top, right, bottom]. */
export function textBox(text: CrestText): [number, number, number, number] {
  const width = text.value.length * CHAR_WIDTH * text.size
  return [text.x - width / 2, text.y - text.size / 2, text.x + width / 2, text.y + text.size / 2]
}


/** Crest painted on the grass behind the goal lines (step 3): the usual size, the smallest worth painting (meters). */
export const GOAL_END_CREST_SIZE = 2.5
export const GOAL_END_CREST_MIN = 1.2
/** Free grass left between the crest and the goal line, and between it and the boards. */
export const GOAL_END_CREST_GAP = 0.3
/** From the goal post to the side of the crest. */
export const GOAL_END_CREST_POST_GAP = 1

export interface GoalEndCrest {
  /** Center of the square (world, meters). */
  x: number
  z: number
  size: number
  /** +1: behind the east goal (x > 0), the top of the crest points to +x; -1: the west one, to -x. */
  end: 1 | -1
}

/**
 * The four crests painted behind the goal lines, one on each side of each goal, between the goal
 * line and the ad boards (where the boards stand, even without boards: adBoards END_OFFSET, kept
 * inside the runoff). None when the strip is too narrow. Read from the field, looking at the goal.
 */
export function goalEndCrests(field: Pick<StadiumSpec['field'], 'length' | 'runoff'>): GoalEndCrest[] {
  const boards = Math.min(END_OFFSET, Math.max(0, field.runoff - RUNOFF_MARGIN))
  const from = LINE_WIDTH / 2 + GOAL_END_CREST_GAP
  const to = boards - GOAL_END_CREST_GAP
  const size = Math.min(GOAL_END_CREST_SIZE, to - from)
  if (size < GOAL_END_CREST_MIN) return []
  const depth = (from + to) / 2
  const side = GOAL_WIDTH / 2 + GOAL_END_CREST_POST_GAP + size / 2
  const crests: GoalEndCrest[] = []
  for (const end of [1, -1] as const) {
    for (const s of [1, -1]) crests.push({ x: end * (field.length / 2 + depth), z: s * side, size, end })
  }
  return crests
}
