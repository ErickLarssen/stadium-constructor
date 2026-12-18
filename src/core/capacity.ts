// Seat capacity: how many seats fit in a row, a section and the whole stadium.
// Pure functions. The 3D scene (phase 3) uses the same seatsInRow, so the
// number on screen always matches the seats that are drawn.

import { type StandBenchCut, standBenchCut } from './benches'
import { AISLE_WIDTH, SEAT_WIDTH } from './constants'
import { buildFrontRing, type FrontRing, frontRingRowGaps, frontRingSeatPlan, frontRingSeating } from './frontRing'
import type { RowGap } from './seating'
import { isSectionBuilt, legLength, type PlanLayout, resolvePlanLayout, ROUNDED_LAYOUT, type SectionPlan, sectionPlan, sideLength } from './sectionPlan'
import { sectionRowGaps } from './rowGaps'
import { sectionAisleRules, legRowSeats, rowPieces } from './rowLayout'
import { standingPeople } from './seating'
import { vomitoryBand } from './vomitoryGeometry'
import type { Section, SectionPlacement, StadiumSpec, Tier } from './spec'
import { resolveTiers, tierAt, type ResolvedTier } from './tierLayout'

export { sideLength }

/**
 * An aisle takes the space of this many seats: at least AISLE_WIDTH (1.0 m).
 * 0.50 m seats -> 2 slots (1.0 m); 0.60 m -> 2 (1.2 m); 0.75 m -> 2 (1.5 m).
 */
export function aisleSlots(seatWidth: number = SEAT_WIDTH): number {
  return Math.ceil(AISLE_WIDTH / seatWidth - 1e-9)
}

/** Number of seat-wide slots in a row (0.5 m each by default). The tiny epsilon avoids losing a slot to rounding. */
export function slotsInRow(rowLength: number, seatWidth: number = SEAT_WIDTH): number {
  return rowLength <= 0 ? 0 : Math.floor(rowLength / seatWidth + 1e-9)
}

/**
 * Whether slot number `slot` (0, 1, 2…) of a row holds a seat (true) or is part of an aisle (false).
 * Used by seatLayout to place the seats with the same pattern that seatsInRow counts.
 */
export function isSeatSlot(slot: number, aisleEvery: number, aisle: number = aisleSlots()): boolean {
  return slot % (aisleEvery + aisle) < aisleEvery
}

/**
 * How many seats fit in a row of the given length.
 * The row is split into 0.5 m slots. The pattern is: `aisleEvery` seats,
 * then an aisle (2 slots), then `aisleEvery` seats again, and so on.
 *
 * Example: 105 m = 210 slots, aisle every 20 seats -> 9 blocks of 20 + 12 = 192.
 */
export function seatsInRow(rowLength: number, aisleEvery: number, seatWidth: number = SEAT_WIDTH): number {
  if (rowLength <= 0 || aisleEvery < 1) return 0
  const slots = slotsInRow(rowLength, seatWidth)
  const period = aisleEvery + aisleSlots(seatWidth)
  const fullBlocks = Math.floor(slots / period)
  const leftover = slots - fullBlocks * period
  return fullBlocks * aisleEvery + Math.min(leftover, aisleEvery)
}

/** Distance of a row from the field line (the radius of a corner row), measured at the middle of the step. */
export function cornerRowRadius(tier: Pick<Tier, 'setback' | 'rowDepth'>, rowIndex: number): number {
  return tier.setback + (rowIndex + 0.5) * tier.rowDepth
}

/** Length of a corner row: a 90° arc. */
export function cornerRowLength(tier: Pick<Tier, 'setback' | 'rowDepth'>, rowIndex: number): number {
  return cornerRowRadius(tier, rowIndex) * (Math.PI / 2)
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
    return sideLength(placement.side, field)
  }
  return cornerRowLength(tier, rowIndex)
}

/** The places of a section, a tier or the stadium: seats and people standing (phase 27, step 4). */
export interface Places {
  seats: number
  standing: number
}

/**
 * Places in one section of a tier (none if it is off, or if the shape has no such section).
 * Each row follows the section plan (sectionPlan.ts), measured at the middle of the step,
 * the same legs the seats are drawn on, cut into zones (popular, VIP, tribune, standing; see seating.ts).
 * The tier must be RESOLVED (absolute setback; see tierLayout.ts).
 */
export function sectionPlaces(
  section: Section,
  tier: Tier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  bench?: StandBenchCut,
): Places {
  if (!isSectionBuilt(section, layout)) return { seats: 0, standing: 0 }
  // The TV booths, the tunnel and the benches in the stand take some rows.
  return placesOnPlan(section, tier, sectionPlan(section.placement, layout, field), sectionRowGaps(tier, section.placement, bench))
}

/** Places of a section whose rows follow `plan` (the oval, the new ring...), with the gaps of its rows. */
function placesOnPlan(section: Section, tier: Tier, plan: Pick<SectionPlan, 'seatLegs'>, gaps: readonly RowGap[]): Places {
  const seating = { ...section, gaps }
  // Straight aisles in the legs that grow from row to row (rowLayout.ts).
  const rules = sectionAisleRules(tier, plan, section)
  const band = vomitoryBand(tier)
  const places = { seats: 0, standing: 0 }
  for (let row = 0; row < tier.rows; row++) {
    const d = cornerRowRadius(tier, row)
    for (const piece of rowPieces(plan, seating, d, rules, tier.aisleEvery, band)) {
      const count = legRowSeats(legLength(piece.leg), piece.seatWidth, tier.aisleEvery, piece.rule, piece.holes, piece.drops)
      // Standing (phase 27, step 4): the same places, each holding STANDING_DENSITY of its area.
      if (piece.zone === 'standing') places.standing += standingPeople(count, tier.rowDepth)
      else places.seats += count
    }
  }
  return places
}

/** Places (seats and standing together) in one section of a tier. */
export function sectionCapacity(
  section: Section,
  tier: Tier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  bench?: StandBenchCut,
): number {
  const places = sectionPlaces(section, tier, field, layout, bench)
  return places.seats + places.standing
}

/** Places in one RESOLVED tier (ring): the sum of its sections (without the seats the benches in the stand take). */
export function tierPlaces(tier: ResolvedTier, field: StadiumSpec['field'], layout: PlanLayout = ROUNDED_LAYOUT, bench?: StandBenchCut): Places {
  // Phase 26: each section with the tier as it is at its place (tierLayout.ts tierAt).
  return tier.sections.reduce(
    (sum, section) => {
      const places = sectionPlaces(section, tierAt(tier, section.placement), field, layout, bench)
      return { seats: sum.seats + places.seats, standing: sum.standing + places.standing }
    },
    { seats: 0, standing: 0 },
  )
}

/** Places (seats and standing together) in one RESOLVED tier. */
export function tierCapacity(tier: ResolvedTier, field: StadiumSpec['field'], layout: PlanLayout = ROUNDED_LAYOUT, bench?: StandBenchCut): number {
  const places = tierPlaces(tier, field, layout, bench)
  return places.seats + places.standing
}

/**
 * Places in the new lower ring in front of the oval (phase 35, frontRing.ts). The benches cannot be in
 * the stand with the new ring (benches.ts benchIssues), so none is cut here.
 */
export function frontRingPlaces(ring: FrontRing): Places {
  return ring.sections.reduce(
    (sum, section) => {
      const places = placesOnPlan(frontRingSeating(section), ring.tier, frontRingSeatPlan(section, ring.tier), frontRingRowGaps(section, ring.tier))
      return { seats: sum.seats + places.seats, standing: sum.standing + places.standing }
    },
    { seats: 0, standing: 0 },
  )
}

/** Seats and people standing in the whole stadium. */
export function computePlaces(spec: StadiumSpec): Places {
  const layout = resolvePlanLayout(spec)
  const bench = standBenchCut(spec.benches)
  const ring = buildFrontRing(spec)
  const start = ring ? frontRingPlaces(ring) : { seats: 0, standing: 0 }
  return resolveTiers(spec.tiers).reduce((sum, tier) => {
    // With the new ring there are no benches in the stand (benches.ts benchIssues).
    const places = tierPlaces(tier, spec.field, layout, ring ? undefined : bench)
    return { seats: sum.seats + places.seats, standing: sum.standing + places.standing }
  }, start)
}

/** Total places in the stadium (seats and standing together). */
export function computeCapacity(spec: StadiumSpec): number {
  const places = computePlaces(spec)
  return places.seats + places.standing
}
