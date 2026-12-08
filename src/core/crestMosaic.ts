// The club crest made of seat colors in one section (phase 19, step 5). Pure functions: no React,
// no three.js.
//
// The crest takes the rows of the section but one at each end, and is as wide as it is tall
// (measured along the slope of the steps), centered along the section. Seen from the field it
// reads upright: the top of the crest is in the back rows, and its right is the right of someone
// on the field looking at the stand (local -x: in the section frame the stand grows to +z).
// Inside the crest each seat takes the color of the crest picture at its spot; seats on the
// transparent parts of the picture, and the tribuna de honra, keep their own color.

import { hexToLinear } from './seatPattern'
import type { SeatTags } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import type { StadiumSpec } from './spec'
import { type RakeTier, resolveTiers, rowRise, tierAt } from './tierLayout'

/** Rows left out at the front and at the back. */
export const MOSAIC_ROW_MARGIN = 1
/** Fewer rows than this: no mosaic (it would not read). */
export const MOSAIC_MIN_ROWS = 6
const MATRIX_SIZE = 16

export interface MosaicFrame {
  /** First (front) and last (back) row of the crest. */
  firstRow: number
  lastRow: number
  /** Width of the crest along the section (meters), centered on local x = 0. */
  width: number
}

/** Where the crest goes in a tier, or null when the tier is too shallow. */
export function mosaicFrame(tier: RakeTier): MosaicFrame | null {
  const firstRow = MOSAIC_ROW_MARGIN
  const lastRow = tier.rows - 1 - MOSAIC_ROW_MARGIN
  const tall = lastRow - firstRow + 1
  if (tall < MOSAIC_MIN_ROWS) return null
  // Average step height (the same for every rake: constant, progressive or C value). The tier must be resolved.
  const riser = tier.rows > 1 ? rowRise(tier, tier.rows - 1) / (tier.rows - 1) : tier.riserHeight
  return { firstRow, lastRow, width: tall * Math.hypot(tier.rowDepth, riser) }
}

/**
 * The spot of the crest picture (0..1 from its left, 0..1 from its TOP) where a seat at local x,
 * in row `row`, falls; null outside the crest.
 */
export function mosaicPoint(frame: MosaicFrame, x: number, row: number): [number, number] | null {
  if (row < frame.firstRow || row > frame.lastRow) return null
  const u = -x / frame.width + 0.5
  if (u < 0 || u > 1) return null
  const tall = frame.lastRow - frame.firstRow + 1
  const v = 1 - (row - frame.firstRow + 0.5) / tall
  return [u, v]
}

/** A picture as the browser gives it: RGBA bytes, row by row from the top. */
export interface MosaicPicture {
  width: number
  height: number
  data: Uint8ClampedArray
}

/**
 * Repaints, in place, the seats of one group (matrices in the section frame, colors r, g, b
 * linear per seat) that fall on an opaque part of the crest picture.
 */
export function paintCrestMosaic(colors: Float32Array, matrices: Float32Array, tags: SeatTags, frame: MosaicFrame, picture: MosaicPicture) {
  const count = tags.row.length
  const cache = new Map<number, [number, number, number]>()
  for (let i = 0; i < count; i++) {
    if (tags.tribune[i]) continue
    const spot = mosaicPoint(frame, matrices[i * MATRIX_SIZE + 12], tags.row[i])
    if (!spot) continue
    const px = Math.min(picture.width - 1, Math.floor(spot[0] * picture.width))
    const py = Math.min(picture.height - 1, Math.floor(spot[1] * picture.height))
    const at = (py * picture.width + px) * 4
    if (picture.data[at + 3] < 128) continue
    const key = (picture.data[at] << 16) | (picture.data[at + 1] << 8) | picture.data[at + 2]
    let color = cache.get(key)
    if (!color) {
      const hex = `#${key.toString(16).padStart(6, '0')}`
      color = hexToLinear(hex)
      cache.set(key, color)
    }
    colors.set(color, i * 3)
  }
}

export type MosaicSide = 'east' | 'north' | 'south'

/** The tier levels that can have the mosaic on a side: built there and deep enough. */
export function mosaicTiers(spec: Pick<StadiumSpec, 'tiers' | 'layout' | 'field'>, side: MosaicSide): (0 | 1 | 2)[] {
  const layout = resolvePlanLayout(spec)
  return resolveTiers(spec.tiers)
    .filter(
      (tier) =>
        mosaicFrame(tierAt(tier, { kind: 'side', side })) !== null &&
        tier.sections.some((s) => s.placement.kind === 'side' && s.placement.side === side && isSectionBuilt(s, layout)),
    )
    .map((tier) => tier.level)
    .sort((a, b) => a - b)
}
