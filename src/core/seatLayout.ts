// Seat positions of a stand section, as instance matrices for InstancedMesh.
// Pure function: no React, no three.js.
// Seats follow the section plan (sectionPlan.ts): each row is split into "legs"
// (straight lines or arcs) and each leg uses the same slot pattern as seatsInRow
// (capacity.ts), so the number of seats drawn is always the number in the capacity badge.

import { SEAT_WIDTH } from './constants'
import { aisleSlots, isSeatSlot, seatsInRow, slotsInRow } from './capacity'
import { SEAT_MODELS } from './seatModels'
import { broadcastGap } from './broadcastGeometry'
import { type RowGap, type SectionSeating, zoneLegs, zoneSeatModel } from './seating'
import { legLength, type PlanLayout, ROUNDED_LAYOUT, type SeatLeg, sectionPlan, type SectionPlan } from './sectionPlan'
import type { SeatModel, SectionPlacement, StadiumSpec, Tier } from './spec'
import { buildStepProfile, type StepTier } from './standGeometry'

export type SeatTier = StepTier & Pick<Tier, 'aisleEvery' | 'broadcast'>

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

/** Called for every seat of a leg: its slot number (aisle slots count too), turn and position. */
type PutSeat = (slot: number, theta: number, x: number, z: number) => void

/** Places the seats of one leg, calling `put` for each one. Used slots are centered on the leg. */
function placeLeg(leg: SeatLeg, aisleEvery: number, seatWidth: number, put: PutSeat) {
  const length = legLength(leg)
  const slots = slotsInRow(length, seatWidth)
  const aisle = aisleSlots(seatWidth)
  if (leg.kind === 'polyline') {
    // Walk along the polyline: each seat goes at its distance s from the start.
    const first = (length - slots * seatWidth) / 2 + seatWidth / 2
    let segment = 0
    let segmentStart = 0
    for (let slot = 0; slot < slots; slot++) {
      if (!isSeatSlot(slot, aisleEvery, aisle)) continue
      const s = first + slot * seatWidth
      let a = leg.points[segment]
      let b = leg.points[segment + 1]
      let segmentLength = Math.hypot(b[0] - a[0], b[1] - a[1])
      while (s > segmentStart + segmentLength && segment < leg.points.length - 2) {
        segmentStart += segmentLength
        segment++
        a = leg.points[segment]
        b = leg.points[segment + 1]
        segmentLength = Math.hypot(b[0] - a[0], b[1] - a[1])
      }
      const dx = (b[0] - a[0]) / segmentLength
      const dz = (b[1] - a[1]) / segmentLength
      const along = s - segmentStart
      put(slot, Math.atan2(-dz, dx), a[0] + dx * along, a[1] + dz * along)
    }
    return
  }
  if (leg.kind === 'line') {
    const dx = (leg.end[0] - leg.start[0]) / length
    const dz = (leg.end[1] - leg.start[1]) / length
    // The seat faces the field: its back points outward, (-dz, dx) (see meshBuilder PlanPath).
    const theta = Math.atan2(-dz, dx)
    const first = (length - slots * seatWidth) / 2 + seatWidth / 2
    for (let slot = 0; slot < slots; slot++) {
      if (!isSeatSlot(slot, aisleEvery, aisle)) continue
      const s = first + slot * seatWidth
      put(slot, theta, leg.start[0] + dx * s, leg.start[1] + dz * s)
    }
    return
  }
  const slotAngle = seatWidth / leg.radius
  const firstAngle = leg.from + (leg.to - leg.from - slots * slotAngle) / 2 + slotAngle / 2
  for (let slot = 0; slot < slots; slot++) {
    if (!isSeatSlot(slot, aisleEvery, aisle)) continue
    const theta = firstAngle + slot * slotAngle
    put(slot, theta, leg.radius * Math.sin(theta), leg.radius * Math.cos(theta))
  }
}

/** Number of seat blocks (groups between aisles) in a leg. */
function blocksInLeg(leg: SeatLeg, aisleEvery: number, seatWidth: number): number {
  const slots = slotsInRow(legLength(leg), seatWidth)
  return Math.ceil(slots / (aisleEvery + aisleSlots(seatWidth)))
}

/**
 * Where each seat of a group is, for the color patterns (seatPattern.ts), one entry per seat:
 *   row     = row number (0 = first row, next to the field)
 *   block   = block of seats between two aisles, counted along the row (0, 1, 2…)
 *   column  = seat number along the row (0, 1, 2…, every piece of the row together)
 *   tribune = 1 for a seat of the tribuna de honra
 */
export interface SeatTags {
  row: Uint16Array
  block: Uint16Array
  column: Uint16Array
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
  seating: SectionSeating & { gap?: RowGap } = {},
): SeatGroup[] {
  const rows = buildStepProfile(tier).map((step) => ({
    y: step.y,
    pieces: zoneLegs(plan.seatLegs((step.dStart + step.dEnd) / 2), seating, (step.dStart + step.dEnd) / 2).map((piece) => ({
      ...piece,
      model: zoneSeatModel(piece.zone, seating),
    })),
  }))
  // First count the seats of each model, then fill one set of arrays per model.
  const counts = new Map<SeatModel, number>()
  for (const row of rows) {
    for (const piece of row.pieces) {
      const seats = seatsInRow(legLength(piece.leg), tier.aisleEvery, piece.seatWidth)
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
        tribune: new Uint8Array(count),
      },
      next: 0,
    }
  })
  rows.forEach((row, rowIndex) => {
    let column = 0
    let blocksBefore = 0
    for (const piece of row.pieces) {
      const group = groups.find((g) => g.model === piece.model)
      if (!group) continue
      const period = tier.aisleEvery + aisleSlots(piece.seatWidth)
      const widen = piece.seatWidth / SEAT_WIDTH
      placeLeg(piece.leg, tier.aisleEvery, piece.seatWidth, (slot, theta, x, z) => {
        const seat = group.next++
        writeSeat(group.matrices, seat * MATRIX_SIZE, theta, x, row.y, z, widen)
        group.tags.row[seat] = rowIndex
        group.tags.block[seat] = blocksBefore + Math.floor(slot / period)
        group.tags.column[seat] = column++
        group.tags.tribune[seat] = piece.zone === 'tribune' ? 1 : 0
      })
      blocksBefore += blocksInLeg(piece.leg, tier.aisleEvery, piece.seatWidth)
    }
  })
  return groups.map(({ model, matrices, tags }) => ({ model, matrices, tags }))
}

/** All the seat matrices of a section in one array (every model together). */
export function planSeatMatrices(
  tier: SeatTier,
  plan: Pick<SectionPlan, 'seatLegs'>,
  seating: SectionSeating & { gap?: RowGap } = {},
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
  seating: SectionSeating = {},
): SeatGroup[] {
  // The TV booths take the middle of the back rows of the main side.
  return planSeatGroups(tier, sectionPlan(placement, layout, field), { ...seating, gap: broadcastGap(tier, placement) })
}

/** Seat matrices of any section, in its local frame. The tier must be resolved. */
export function sectionSeatMatrices(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SectionSeating = {},
): Float32Array {
  return planSeatMatrices(tier, sectionPlan(placement, layout, field), { ...seating, gap: broadcastGap(tier, placement) })
}

/** Reads the position (translation) of seat number `index` from a matrices array. */
export function seatPosition(matrices: Float32Array, index: number): [number, number, number] {
  const o = index * MATRIX_SIZE
  return [matrices[o + 12], matrices[o + 13], matrices[o + 14]]
}
