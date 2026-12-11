// Seat positions of a stand section, as instance matrices for InstancedMesh.
// Pure function: no React, no three.js.
// Seats follow the section plan (sectionPlan.ts): each row is split into "legs"
// (straight lines or arcs) and each leg uses the same slot pattern as seatsInRow
// (capacity.ts), so the number of seats drawn is always the number in the capacity badge.

import { SEAT_WIDTH } from './constants'
import { SEAT_MODELS } from './seatModels'
import { type SeatingWithBench, sectionRowGaps } from './rowGaps'
import { legPointAt, legRow, legRowSeats, rowPieces, sectionAisleRules } from './rowLayout'
import { vomitoryBand } from './vomitoryGeometry'
import { type SeatingWithGaps, zoneSeatModel } from './seating'
import { legLength, type PlanLayout, ROUNDED_LAYOUT, type SectionPlan, sectionPlan } from './sectionPlan'
import type { SeatModel, SectionPlacement, StadiumSpec, Tier } from './spec'
import { buildStepProfile, type StepTier } from './standGeometry'

export type SeatTier = StepTier & Pick<Tier, 'aisleEvery' | 'broadcast' | 'tunnel' | 'level' | 'vomitories'>

/** Floats per instance matrix (a 4x4 matrix). */
export const MATRIX_SIZE = 16

/**
 * Writes one seat matrix: stretched sideways by `widen` (wider seats: VIP, tribune),
 * turned by θ around Y (θ = 0 faces local -Z, toward the field) and moved to (x, y, z).
 * Column-major, the format three.js expects.
 */
function writeSeat(matrices: Float32Array, offset: number, theta: number, x: number, y: number, z: number, widen = 1) {
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  matrices[offset + 0] = cos * widen
  matrices[offset + 2] = -sin * widen
  matrices[offset + 5] = 1
  matrices[offset + 8] = sin
  matrices[offset + 10] = cos
  matrices[offset + 12] = x
  matrices[offset + 13] = y
  matrices[offset + 14] = z
  matrices[offset + 15] = 1
}

/**
 * Where each seat of a group is, for the color patterns (seatPattern.ts), one entry per seat:
 *   row     = row number (0 = first row, next to the field)
 *   block   = block of seats between two aisles, counted along the row (0, 1, 2…)
 *   column  = seat number along the row (0, 1, 2…, every piece of the row together)
 *   lane    = phase 27, step 3: the seat's place across the rows, lined up from row to row: the
 *             share of the piece where the seat is, times the seats that fit in the first row's
 *             piece (straight sides: about the seat number; curves: the same share in every row,
 *             like the radial aisles). Vertical and diagonal stripes use it, so they never zigzag.
 *   tribune = 1 for a seat of the tribuna de honra
 */
export interface SeatTags {
  row: Uint16Array
  block: Uint16Array
  column: Uint16Array
  lane: Uint16Array
  tribune: Uint8Array
}

/** The seats of one model in a section: drawn together, in one InstancedMesh. */
export interface SeatGroup {
  model: SeatModel
  matrices: Float32Array
  tags: SeatTags
}

/**
 * Seat matrices of a section, grouped by seat model, following its plan.
 * Each row sits at the middle of its step. `seating` (sector type, tribune, seat model)
 * decides the width and the model of the seats of each piece of a row.
 * Only models with at least one seat are returned, in the order of SEAT_MODELS.
 */
export function planSeatGroups(
  tier: SeatTier,
  plan: Pick<SectionPlan, 'seatLegs'>,
  seating: SeatingWithGaps = {},
): SeatGroup[] {
  // Straight aisles in the legs that grow from row to row (rowLayout.ts).
  const rules = sectionAisleRules(tier, plan, seating)
  // Vomitories take seats in the middle rows (vomitoryGeometry.ts).
  const band = vomitoryBand(tier)
  const rows = buildStepProfile(tier).map((step) => ({
    y: step.y,
    pieces: rowPieces(plan, seating, (step.dStart + step.dEnd) / 2, rules, tier.aisleEvery, band).map((piece) => ({
      ...piece,
      model: zoneSeatModel(piece.zone, seating),
    })),
  }))
  // First count the seats of each model, then fill one set of arrays per model.
  const counts = new Map<SeatModel, number>()
  for (const row of rows) {
    for (const piece of row.pieces) {
      // A standing sector has no seats (its rails: planStandingRails).
      if (piece.zone === 'standing') continue
      const seats = legRowSeats(legLength(piece.leg), piece.seatWidth, tier.aisleEvery, piece.rule, piece.holes, piece.drops)
      counts.set(piece.model, (counts.get(piece.model) ?? 0) + seats)
    }
  }
  const groups = SEAT_MODELS.filter((model) => (counts.get(model) ?? 0) > 0).map((model) => {
    const count = counts.get(model) ?? 0
    return {
      model,
      matrices: new Float32Array(count * MATRIX_SIZE),
      tags: {
        row: new Uint16Array(count),
        block: new Uint16Array(count),
        column: new Uint16Array(count),
        lane: new Uint16Array(count),
        tribune: new Uint8Array(count),
      },
      next: 0,
    }
  })
  // Lanes: seats that fit in each piece of the first row, and where each piece's lanes start.
  const firstPieces = rows[0]?.pieces ?? []
  const laneCounts = firstPieces.map((piece) => Math.max(1, Math.round(legLength(piece.leg) / piece.seatWidth)))
  const laneStarts = laneCounts.map((_, i) => laneCounts.slice(0, i).reduce((a, b) => a + b, 0))
  rows.forEach((row, rowIndex) => {
    let column = 0
    let blocksBefore = 0
    const sameShape = row.pieces.length === firstPieces.length
    row.pieces.forEach((piece, p) => {
      const group = piece.zone === 'standing' ? undefined : groups.find((g) => g.model === piece.model)
      if (!group) return
      const widen = piece.seatWidth / SEAT_WIDTH
      const length = legLength(piece.leg)
      const layout = legRow(length, piece.seatWidth, tier.aisleEvery, piece.rule, piece.holes, piece.drops)
      layout.seats.forEach((at, i) => {
        const { x, z, theta } = legPointAt(piece.leg, at)
        const seat = group.next++
        writeSeat(group.matrices, seat * MATRIX_SIZE, theta, x, row.y, z, widen)
        group.tags.row[seat] = rowIndex
        group.tags.block[seat] = blocksBefore + layout.blocks[i]
        group.tags.lane[seat] = sameShape && length > 0 ? laneStarts[p] + Math.min(laneCounts[p] - 1, Math.floor((at / length) * laneCounts[p])) : column
        group.tags.column[seat] = column++
        group.tags.tribune[seat] = piece.zone === 'tribune' ? 1 : 0
      })
      blocksBefore += layout.blockCount
    })
  })
  return groups.map(({ model, matrices, tags }) => ({ model, matrices, tags }))
}

/** All the seat matrices of a section in one array (every model together). */
export function planSeatMatrices(
  tier: SeatTier,
  plan: Pick<SectionPlan, 'seatLegs'>,
  seating: SeatingWithGaps = {},
): Float32Array {
  const groups = planSeatGroups(tier, plan, seating)
  const matrices = new Float32Array(groups.reduce((sum, group) => sum + group.matrices.length, 0))
  let offset = 0
  for (const group of groups) {
    matrices.set(group.matrices, offset)
    offset += group.matrices.length
  }
  return matrices
}

/** Seats of one straight side, in the side's local frame (u along the side, d away from the field). */
export function sideSeatMatrices(tier: SeatTier, length: number): Float32Array {
  return planSeatMatrices(tier, {
    seatLegs: (d) => [{ kind: 'line', start: [-length / 2, d], end: [length / 2, d] }],
  })
}

/** Seats of one rounded corner (a 90° arc per row), each turned to face the field corner. */
export function cornerSeatMatrices(tier: SeatTier): Float32Array {
  return planSeatMatrices(tier, { seatLegs: (d) => [{ kind: 'arc', radius: d, from: 0, to: Math.PI / 2 }] })
}

/** Seat matrices of any section, grouped by seat model, in its local frame. The tier must be resolved. */
export function sectionSeatGroups(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SeatingWithBench = {},
): SeatGroup[] {
  // The TV booths and the tunnel take the middle of some rows.
  return planSeatGroups(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement, seating.bench) })
}

/** Seat matrices of any section, in its local frame. The tier must be resolved. */
export function sectionSeatMatrices(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SeatingWithBench = {},
): Float32Array {
  return planSeatMatrices(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement, seating.bench) })
}

/** Reads the position (translation) of seat number `index` from a matrices array. */
export function seatPosition(matrices: Float32Array, index: number): [number, number, number] {
  const o = index * MATRIX_SIZE
  return [matrices[o + 12], matrices[o + 13], matrices[o + 14]]
}

/**
 * Phase 27, step 4: the rails of the standing pieces of a section, one matrix per seat place (the
 * places a popular sector would have, so the rails line up with the aisles). Each matrix places one
 * rail piece (seatModels.ts buildStandingRailModel) like a seat: at the middle of the step, facing
 * the field; side by side they make a continuous rail in front of each row.
 */
export function planStandingRails(tier: SeatTier, plan: Pick<SectionPlan, 'seatLegs'>, seating: SeatingWithGaps = {}): Float32Array {
  const rules = sectionAisleRules(tier, plan, seating)
  const band = vomitoryBand(tier)
  const out: number[] = []
  for (const step of buildStepProfile(tier)) {
    for (const piece of rowPieces(plan, seating, (step.dStart + step.dEnd) / 2, rules, tier.aisleEvery, band)) {
      if (piece.zone !== 'standing') continue
      const layout = legRow(legLength(piece.leg), piece.seatWidth, tier.aisleEvery, piece.rule, piece.holes, piece.drops)
      for (const at of layout.seats) {
        const { x, z, theta } = legPointAt(piece.leg, at)
        const matrix = new Float32Array(MATRIX_SIZE)
        writeSeat(matrix, 0, theta, x, step.y, z)
        out.push(...matrix)
      }
    }
  }
  return new Float32Array(out)
}

/** planStandingRails for one section of a stadium (with its gaps: booths, tunnel, benches). */
export function sectionStandingRails(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SeatingWithBench = {},
): Float32Array {
  if (seating.seating !== 'standing') return new Float32Array()
  return planStandingRails(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement, seating.bench) })
}
