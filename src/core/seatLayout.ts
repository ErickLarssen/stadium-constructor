// Seat positions of a stand section (straight side or corner), as instance matrices for InstancedMesh.
// Pure function: no React, no three.js.
// Uses the same slot pattern as seatsInRow (capacity.ts), so the number of
// seats drawn is always the number shown in the capacity badge.

import { SEAT_WIDTH } from './constants'
import { cornerRowLength, cornerRowRadius, isSeatSlot, seatsInRow, sideLength, slotsInRow } from './capacity'
import type { SectionPlacement, StadiumSpec } from './spec'
import { buildStepProfile, type StepTier } from './standGeometry'

export type SeatTier = StepTier & { aisleEvery: number }

/** Floats per instance matrix (a 4x4 matrix). */
export const MATRIX_SIZE = 16

/**
 * Instance matrices of every seat of one straight side, in the side's local frame
 * (u along the side, d away from the field, y up; see standGeometry.ts).
 * Each matrix only moves the seat (no rotation): the seat model already faces the field.
 * Layout: 16 floats per seat, column-major, the format three.js expects.
 */
export function sideSeatMatrices(tier: SeatTier, length: number): Float32Array {
  const steps = buildStepProfile(tier)
  const slots = slotsInRow(length)
  const seatsPerRow = seatsInRow(length, tier.aisleEvery)
  const matrices = new Float32Array(seatsPerRow * steps.length * MATRIX_SIZE)

  // The slots are centered on the side: the first slot's center is here.
  const firstU = -(slots * SEAT_WIDTH) / 2 + SEAT_WIDTH / 2

  let offset = 0
  for (const step of steps) {
    const d = (step.dStart + step.dEnd) / 2 // middle of the step
    for (let slot = 0; slot < slots; slot++) {
      if (!isSeatSlot(slot, tier.aisleEvery)) continue
      const u = firstU + slot * SEAT_WIDTH
      // Identity matrix with a translation (u, y, d) in the last column.
      matrices[offset + 0] = 1
      matrices[offset + 5] = 1
      matrices[offset + 10] = 1
      matrices[offset + 12] = u
      matrices[offset + 13] = step.y
      matrices[offset + 14] = d
      matrices[offset + 15] = 1
      offset += MATRIX_SIZE
    }
  }
  return matrices
}

/**
 * Instance matrices of every seat of one corner, in the corner's local frame
 * (centered on the field corner; angle θ from 0 to 90°, see standGeometry.ts).
 * Each row is an arc at the middle of its step. Seats are spread along the arc
 * with the same slot/aisle pattern as seatsInRow, and each one is turned so it
 * faces the field corner (rotation θ around Y).
 */
export function cornerSeatMatrices(tier: SeatTier): Float32Array {
  const steps = buildStepProfile(tier)

  let total = 0
  for (let row = 0; row < steps.length; row++) {
    total += seatsInRow(cornerRowLength(tier, row), tier.aisleEvery)
  }
  const matrices = new Float32Array(total * MATRIX_SIZE)

  let offset = 0
  steps.forEach((step, row) => {
    const radius = cornerRowRadius(tier, row)
    const slots = slotsInRow(cornerRowLength(tier, row))
    const slotAngle = SEAT_WIDTH / radius
    // Center the used slots on the 90° arc.
    const firstAngle = (Math.PI / 2 - slots * slotAngle) / 2 + slotAngle / 2
    for (let slot = 0; slot < slots; slot++) {
      if (!isSeatSlot(slot, tier.aisleEvery)) continue
      const theta = firstAngle + slot * slotAngle
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)
      // Rotation θ around Y + translation, column-major.
      matrices[offset + 0] = cos
      matrices[offset + 2] = -sin
      matrices[offset + 5] = 1
      matrices[offset + 8] = sin
      matrices[offset + 10] = cos
      matrices[offset + 12] = radius * sin
      matrices[offset + 13] = step.y
      matrices[offset + 14] = radius * cos
      matrices[offset + 15] = 1
      offset += MATRIX_SIZE
    }
  })
  return matrices
}

/** Seat matrices of any section (side or corner), in its local frame. The tier must be resolved. */
export function sectionSeatMatrices(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
): Float32Array {
  return placement.kind === 'side'
    ? sideSeatMatrices(tier, sideLength(placement.side, field))
    : cornerSeatMatrices(tier)
}

/** Reads the position (translation) of seat number `index` from a matrices array. */
export function seatPosition(matrices: Float32Array, index: number): [number, number, number] {
  const o = index * MATRIX_SIZE
  return [matrices[o + 12], matrices[o + 13], matrices[o + 14]]
}
