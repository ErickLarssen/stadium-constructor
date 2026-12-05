// Seat positions of a straight-side stand, as instance matrices for InstancedMesh.
// Pure function: no React, no three.js.
// Uses the same slot pattern as seatsInRow (capacity.ts), so the number of
// seats drawn is always the number shown in the capacity badge.

import { SEAT_WIDTH } from './constants'
import { isSeatSlot, seatsInRow, slotsInRow } from './capacity'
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

/** Reads the position (translation) of seat number `index` from a matrices array. */
export function seatPosition(matrices: Float32Array, index: number): [number, number, number] {
  const o = index * MATRIX_SIZE
  return [matrices[o + 12], matrices[o + 13], matrices[o + 14]]
}
