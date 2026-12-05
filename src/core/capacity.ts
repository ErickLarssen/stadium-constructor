// Seat capacity: how many seats fit in a row, a section and the whole stadium.
// Pure functions. The 3D scene (phase 3) uses the same seatsInRow, so the
// number on screen always matches the seats that are drawn.

import { AISLE_WIDTH, SEAT_WIDTH } from './constants'
import type { Section, SectionPlacement, StadiumSpec, Tier } from './spec'

/** An aisle takes the space of this many seats (1.0 m / 0.5 m = 2). */
const AISLE_SLOTS = Math.round(AISLE_WIDTH / SEAT_WIDTH)

/**
 * How many seats fit in a row of the given length.
 * The row is split into 0.5 m slots. The pattern is: `aisleEvery` seats,
 * then an aisle (2 slots), then `aisleEvery` seats again, and so on.
 *
 * Example: 105 m = 210 slots, aisle every 20 seats -> 9 blocks of 20 + 12 = 192.
 */
export function seatsInRow(rowLength: number, aisleEvery: number): number {
  if (rowLength <= 0 || aisleEvery < 1) return 0
  // The tiny epsilon avoids losing a seat to rounding (e.g. 104.99999 / 0.5).
  const slots = Math.floor(rowLength / SEAT_WIDTH + 1e-9)
  const period = aisleEvery + AISLE_SLOTS
  const fullBlocks = Math.floor(slots / period)
  const leftover = slots - fullBlocks * period
  return fullBlocks * aisleEvery + Math.min(leftover, aisleEvery)
}

/**
 * Length of a row, in meters.
 * - Straight side: same length as the field side it faces
 *   (east/west follow the 105 m touchlines, north/south the 68 m goal lines).
 * - Corner: a 90° arc centered on the field corner. The radius is measured
 *   at the middle of the step: setback + (rowIndex + 0.5) * rowDepth.
 */
export function rowLength(
  placement: SectionPlacement,
  tier: Pick<Tier, 'setback' | 'rowDepth'>,
  field: StadiumSpec['field'],
  rowIndex: number,
): number {
  if (placement.kind === 'side') {
    return placement.side === 'east' || placement.side === 'west' ? field.length : field.width
  }
  const radius = tier.setback + (rowIndex + 0.5) * tier.rowDepth
  return radius * (Math.PI / 2)
}

/** Seats in one section of a tier (0 if the section is disabled). */
export function sectionCapacity(section: Section, tier: Tier, field: StadiumSpec['field']): number {
  if (!section.enabled) return 0
  let total = 0
  for (let row = 0; row < tier.rows; row++) {
    total += seatsInRow(rowLength(section.placement, tier, field, row), tier.aisleEvery)
  }
  return total
}

/** Seats in one tier (ring): the sum of its sections. */
export function tierCapacity(tier: Tier, field: StadiumSpec['field']): number {
  return tier.sections.reduce((sum, section) => sum + sectionCapacity(section, tier, field), 0)
}

/** Total seats in the stadium. */
export function computeCapacity(spec: StadiumSpec): number {
  return spec.tiers.reduce((sum, tier) => sum + tierCapacity(tier, spec.field), 0)
}
