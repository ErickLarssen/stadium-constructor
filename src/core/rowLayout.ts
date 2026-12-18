// Where the seats and the aisles of one row go (phase 14). Pure functions: no React, no three.js.
// Capacity, seat drawing and the aisle stairs all use this file, so they always agree.
//
// Two rules, per leg of a section (a leg = a straight line, an arc or a polyline of a row):
//
//   classic: legs that are the SAME length in every row (straight sides). The row is cut into
//            seat-wide slots, centered; `aisleEvery` seats, an aisle, `aisleEvery` seats…
//            (seatsInRow in capacity.ts). The aisles are in the same place in every row.
//
//   radial:  legs that grow from row to row (corners, the curves of an oval). With the classic
//            rule their aisles would move a little in every row. Instead, the leg is split into
//            `blocks` equal parts, with an aisle at every split, at the same FRACTION of the row
//            in every row: the aisles form straight lines from the field outward, like spokes.
//            `blocks` is chosen on the longest row, so no block has more than `aisleEvery` seats;
//            the aisles keep their width (at least 1 m). Approved by the owner on 2026-12-06.
//
//   corner seen from above (radial):      ╲  ╲ │ ╱  ╱   <- aisles: straight lines
//                                          ╲ ╲│╱ ╱
//                                           field corner

import { aisleSlots, isSeatSlot, seatsInRow, slotsInRow } from './capacity'
import { legSpanAtX, legSpanNearLine, type SeatingWithGaps, type SectionSeating, type ZoneLeg, zoneLegs } from './seating'
import { legLength, type SeatLeg, type SectionPlan } from './sectionPlan'
import type { Tier } from './spec'

export type AisleRule = { kind: 'classic' } | { kind: 'radial'; blocks: number }

/**
 * Vomitories (phase 14): an opening in the middle of a tier on some aisles. The rows it takes
 * lose the seats next to that aisle: everything within VOMITORY_HOLE of the aisle's middle
 * (the opening, its walls and a little room). See vomitoryGeometry.ts.
 */
export const VOMITORY_WIDTH = 2.4
export const VOMITORY_WALL = 0.25
export const VOMITORY_HOLE = VOMITORY_WIDTH / 2 + VOMITORY_WALL
/** A vomitory on every this-many aisles of a leg (and at least one per leg with aisles). */
export const VOMITORY_EVERY = 3

/** Which aisles (their middles) get a vomitory: every VOMITORY_EVERY-th, centered on the leg. */
export function vomitoryAisles(aisles: readonly number[]): number[] {
  if (aisles.length === 0) return []
  const start = Math.floor(((aisles.length - 1) % VOMITORY_EVERY) / 2)
  return aisles.filter((_, i) => i >= start && (i - start) % VOMITORY_EVERY === 0)
}

/** Rows (by their middle, meters from the field line) where the vomitories take seats. */
export interface VomitoryBand {
  from: number
  to: number
}

export const CLASSIC: AisleRule = { kind: 'classic' }

/** One row of one leg: where each seat is (meters along the leg), its block, and the aisle middles. */
export interface LegRow {
  /** Distance of each seat's center from the start of the leg. */
  seats: number[]
  /** Block of each seat (0, 1, 2… along the leg). */
  blocks: number[]
  /** Distance of the middle of every aisle between two blocks. */
  aisles: number[]
  /** Number of blocks of the leg (for the block numbers of the next leg). */
  blockCount: number
}

/** Width of an aisle for seats of this width (whole seat slots, at least 1 m). */
export function aisleWidth(seatWidth: number): number {
  return aisleSlots(seatWidth) * seatWidth
}

/** Radial rule: how many equal blocks a leg needs so that its longest row has at most `aisleEvery` seats per block. */
export function radialBlocks(longest: number, aisleEvery: number, seatWidth: number): number {
  const aisle = aisleWidth(seatWidth)
  return Math.max(1, Math.ceil((longest + aisle) / (aisleEvery * seatWidth + aisle) - 1e-9))
}

/** Seats and aisles of one row of a leg of this length. */
export function legRow(
  length: number,
  seatWidth: number,
  aisleEvery: number,
  rule: AisleRule = CLASSIC,
  holes: readonly number[] = [],
  drops: readonly (readonly [number, number])[] = [],
): LegRow {
  const row = legRowAisles(length, seatWidth, aisleEvery, rule)
  if (holes.length === 0 && drops.length === 0) return row
  // Vomitories: no seat within VOMITORY_HOLE of their aisle (counting the seat's own half width).
  // Drops (benches in the stand): no seat touching the stretch; the aisles stay where they are.
  const keep = row.seats.map(
    (s) =>
      holes.every((h) => Math.abs(s - h) >= VOMITORY_HOLE + seatWidth / 2 - 1e-9) &&
      drops.every(([a, b]) => s + seatWidth / 2 <= a + 1e-9 || s - seatWidth / 2 >= b - 1e-9),
  )
  return { ...row, seats: row.seats.filter((_, i) => keep[i]), blocks: row.blocks.filter((_, i) => keep[i]) }
}

function legRowAisles(length: number, seatWidth: number, aisleEvery: number, rule: AisleRule): LegRow {
  const seats: number[] = []
  const blocks: number[] = []
  const aisles: number[] = []
  if (length <= 0 || aisleEvery < 1) return { seats, blocks, aisles, blockCount: 0 }
  if (rule.kind === 'classic') {
    const slots = slotsInRow(length, seatWidth)
    const aisle = aisleSlots(seatWidth)
    const period = aisleEvery + aisle
    const first = (length - slots * seatWidth) / 2 + seatWidth / 2
    for (let slot = 0; slot < slots; slot++) {
      if (isSeatSlot(slot, aisleEvery, aisle)) {
        seats.push(first + slot * seatWidth)
        blocks.push(Math.floor(slot / period))
      } else if (isSeatSlot(slot - 1, aisleEvery, aisle) && slot > 0 && slot + aisle < slots) {
        // The first slot of an aisle with seats after it (not the empty end of a row).
        aisles.push(first + (slot + (aisle - 1) / 2) * seatWidth)
      }
    }
    return { seats, blocks, aisles, blockCount: Math.ceil(slots / period) }
  }
  const count = rule.blocks
  const part = length / count
  const half = aisleWidth(seatWidth) / 2
  for (let k = 0; k < count; k++) {
    const from = k * part + (k > 0 ? half : 0)
    const to = (k + 1) * part - (k < count - 1 ? half : 0)
    const n = Math.max(0, Math.floor((to - from) / seatWidth + 1e-9))
    const start = from + (to - from - n * seatWidth) / 2 + seatWidth / 2
    for (let i = 0; i < n; i++) {
      seats.push(start + i * seatWidth)
      blocks.push(k)
    }
    if (k > 0) aisles.push(k * part)
  }
  return { seats, blocks, aisles, blockCount: count }
}

/** Number of seats in one row of a leg (fast path for the classic rule). */
export function legRowSeats(
  length: number,
  seatWidth: number,
  aisleEvery: number,
  rule: AisleRule = CLASSIC,
  holes: readonly number[] = [],
  drops: readonly (readonly [number, number])[] = [],
): number {
  if (rule.kind === 'classic' && holes.length === 0 && drops.length === 0) return seatsInRow(length, aisleEvery, seatWidth)
  return legRow(length, seatWidth, aisleEvery, rule, holes, drops).seats.length
}

/** A point of a leg at distance `s` from its start, with the turn θ of a seat there (θ = 0 faces local -Z). */
export function legPointAt(leg: SeatLeg, s: number): { x: number; z: number; theta: number } {
  if (leg.kind === 'arc') {
    const theta = leg.from + s / leg.radius
    return { x: leg.radius * Math.sin(theta), z: leg.radius * Math.cos(theta), theta }
  }
  if (leg.kind === 'line') {
    const length = legLength(leg)
    const dx = (leg.end[0] - leg.start[0]) / length
    const dz = (leg.end[1] - leg.start[1]) / length
    // The seat faces the field: its back points outward, (-dz, dx) (see meshBuilder PlanPath).
    return { x: leg.start[0] + dx * s, z: leg.start[1] + dz * s, theta: Math.atan2(-dz, dx) }
  }
  let walked = 0
  for (let i = 1; i < leg.points.length; i++) {
    const a = leg.points[i - 1]
    const b = leg.points[i]
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (segment === 0) continue
    if (s <= walked + segment || i === leg.points.length - 1) {
      const dx = (b[0] - a[0]) / segment
      const dz = (b[1] - a[1]) / segment
      const along = s - walked
      return { x: a[0] + dx * along, z: a[1] + dz * along, theta: Math.atan2(-dz, dx) }
    }
    walked += segment
  }
  const [x, z] = leg.points[0]
  return { x, z, theta: 0 }
}

/** The tier fields the rules depend on. */
type RowsTier = Pick<Tier, 'rows' | 'rowDepth' | 'setback' | 'aisleEvery'>

/** Middle of row r (distance from the field line), where its seats stand. */
function rowMiddle(tier: RowsTier, r: number): number {
  return tier.setback + (r + 0.5) * tier.rowDepth
}

/**
 * The rule of each piece of a section's rows (zoneLegs: one per leg, or three with a tribune):
 * radial for the pieces that grow from the first row to the last (by more than 1 cm), classic for
 * the others. A section whose rows do not all have the same number of pieces keeps the classic
 * rule everywhere. Phase 27, step 1: the pieces beside a tribune get their own rule too, so on an
 * oval their aisles stay in line from row to row (before, they were always classic).
 */
export function sectionAisleRules(tier: RowsTier, plan: Pick<SectionPlan, 'seatLegs'>, seating: SectionSeating): AisleRule[] {
  if (tier.rows < 1) return []
  const first = zoneLegs(plan.seatLegs(rowMiddle(tier, 0)), seating)
  const last = zoneLegs(plan.seatLegs(rowMiddle(tier, tier.rows - 1)), seating)
  if (first.length !== last.length) return first.map(() => CLASSIC)
  return first.map((piece, i) => {
    const front = legLength(piece.leg)
    const back = legLength(last[i].leg)
    if (Math.abs(back - front) <= 0.01) return CLASSIC
    return { kind: 'radial', blocks: radialBlocks(Math.max(front, back), tier.aisleEvery, piece.seatWidth) }
  })
}

/** One piece of a row with the rule its seats follow. */
export interface RowPiece extends ZoneLeg {
  rule: AisleRule
  /** Middles of the aisles with a vomitory in this row (empty outside the vomitory rows). */
  holes: number[]
  /** Stretches along the piece (from, to) left without seats: benches in the stand (off-center gaps). */
  drops: [number, number][]
}

/** Where an arc leg is between angles a0 and a1: [from, to] meters along it, or null (other legs: never). */
export function legSpanAtAngle(leg: SeatLeg, a0: number, a1: number): [number, number] | null {
  if (leg.kind !== 'arc') return null
  const from = Math.max(leg.from, Math.min(a0, a1))
  const to = Math.min(leg.to, Math.max(a0, a1))
  return to > from ? [(from - leg.from) * leg.radius, (to - leg.from) * leg.radius] : null
}

/**
 * The pieces of a row (zoneLegs) with their rules. A row cut by a tribune or a gap (straight
 * sides only: TV booths, tunnel) keeps the classic rule for its pieces.
 */
export function rowPieces(
  plan: Pick<SectionPlan, 'seatLegs'>,
  seating: SeatingWithGaps,
  d: number,
  rules: readonly AisleRule[],
  aisleEvery = 1,
  vomitories?: VomitoryBand,
): RowPiece[] {
  const legs = plan.seatLegs(d)
  const pieces = zoneLegs(legs, seating)
  const inBand = vomitories !== undefined && d >= vomitories.from && d < vomitories.to
  const offCenter = (seating.gaps ?? []).filter((g) => (g.x || g.line || g.angle) && d >= g.from && d < g.to)
  return pieces.map((piece, i) => {
    const rule = pieces.length === rules.length ? rules[i] : CLASSIC
    const holes = inBand ? vomitoryAisles(legRowAisles(legLength(piece.leg), piece.seatWidth, aisleEvery, rule).aisles) : []
    const drops = offCenter.flatMap((g) => {
      const span = g.x
        ? legSpanAtX(piece.leg, g.x[0], g.x[1])
        : g.line
          ? legSpanNearLine(piece.leg, g.line, (s) => legPointAt(piece.leg, s))
          : g.angle
            ? legSpanAtAngle(piece.leg, g.angle[0], g.angle[1])
            : null
      return span ? [span] : []
    })
    return { ...piece, rule, holes, drops }
  })
}
