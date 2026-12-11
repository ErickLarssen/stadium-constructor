// Text made of seat colors (phase 27, step 3). Pure functions: no React, no three.js.
//
// Like the crest mosaic (crestMosaic.ts): the seats of one straight side of one tier take the color
// of a picture of the text where they are. The text is centered along the side and takes the rows
// of the tier but one at each end; when it is too long for the side, the letters get lower (fewer
// rows) until the text fits. Below MOSAIC_MIN_ROWS rows the letters would not read: no text.
// The picture itself (letters drawn with the system font) is made in the scene, which measures it;
// here the text is only a width-to-height ratio.

import { MOSAIC_MIN_ROWS, MOSAIC_ROW_MARGIN, type MosaicFrame } from './crestMosaic'
import { legLength, type SectionPlan } from './sectionPlan'
import { type RakeTier, rowRise } from './tierLayout'

/** Meters left free at each end of the side. Not from REFERENCIAS.md: a look, not a rule. */
export const SEAT_TEXT_SIDE_MARGIN = 2
/**
 * Rough width-to-height ratio of one capital letter in a bold system font, for the panel's
 * "it fits" check (the scene measures the real text).
 */
export const LETTER_ASPECT = 0.7

/** Length of a slope of the tier (front to back of one step, along the steps): the height of one "row pixel". */
function slopeOfRow(tier: RakeTier): number {
  const riser = tier.rows > 1 ? rowRise(tier, tier.rows - 1) / (tier.rows - 1) : tier.riserHeight
  return Math.hypot(tier.rowDepth, riser)
}

/** The longest text width (meters) on a side: its front row, less a margin at each end. */
export function seatTextMaxWidth(tier: Pick<RakeTier, 'setback' | 'rowDepth'>, plan: Pick<SectionPlan, 'seatLegs'>): number {
  const length = plan.seatLegs(tier.setback + (MOSAIC_ROW_MARGIN + 0.5) * tier.rowDepth).reduce((sum, leg) => sum + legLength(leg), 0)
  return Math.max(0, length - 2 * SEAT_TEXT_SIDE_MARGIN)
}

/**
 * Where the text goes in a tier (as a mosaic frame), for a text picture `aspect` times wider than
 * tall and at most `maxWidth` meters wide; null when it would be lower than MOSAIC_MIN_ROWS rows.
 */
export function seatTextFrame(tier: RakeTier, aspect: number, maxWidth: number): MosaicFrame | null {
  const available = tier.rows - 2 * MOSAIC_ROW_MARGIN
  if (available < MOSAIC_MIN_ROWS || aspect <= 0) return null
  const slope = slopeOfRow(tier)
  const tall = Math.min(available, Math.floor(maxWidth / (aspect * slope)))
  if (tall < MOSAIC_MIN_ROWS) return null
  // Centered among the rows the tier has room for.
  const firstRow = MOSAIC_ROW_MARGIN + Math.floor((available - tall) / 2)
  return { firstRow, lastRow: firstRow + tall - 1, width: tall * slope * aspect }
}

/** Rough ratio of a text picture (for the panel): letters side by side. */
export function roughTextAspect(text: string): number {
  return Math.max(1, text.length) * LETTER_ASPECT
}
