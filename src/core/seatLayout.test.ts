import { describe, expect, it } from 'vitest'
import { sectionCapacity, seatsInRow, sideLength } from './capacity'
import { SEAT_WIDTH } from './constants'
import { cornerSeatMatrices, MATRIX_SIZE, seatPosition, sectionSeatMatrices, sideSeatMatrices } from './seatLayout'
import { createDefaultSpec } from './spec'

const spec = createDefaultSpec()
const tier = spec.tiers[0]

describe('sideSeatMatrices', () => {
  it('draws exactly as many seats as the capacity counts, on every side', () => {
    for (const section of tier.sections) {
      if (section.placement.kind !== 'side') continue
      const matrices = sideSeatMatrices(tier, sideLength(section.placement.side, spec.field))
      expect(matrices.length / MATRIX_SIZE).toBe(sectionCapacity(section, tier, spec.field))
    }
  })

  it('matches seatsInRow for many row lengths and aisle settings', () => {
    for (let length = 0.5; length < 130; length += 0.37) {
      for (const aisleEvery of [1, 3, 7, 14, 20, 33]) {
        const oneRow = { ...tier, rows: 1, aisleEvery }
        expect(sideSeatMatrices(oneRow, length).length / MATRIX_SIZE).toBe(seatsInRow(length, aisleEvery))
      }
    }
  })

  it('keeps seats inside the side, on the tread, in the middle of the step', () => {
    const matrices = sideSeatMatrices(tier, 105)
    const count = matrices.length / MATRIX_SIZE
    for (let i = 0; i < count; i++) {
      const [u, y, d] = seatPosition(matrices, i)
      expect(Math.abs(u)).toBeLessThanOrEqual(52.5 - SEAT_WIDTH / 2 + 1e-6)
      const row = Math.round((y - tier.baseHeight) / tier.riserHeight)
      expect(row).toBeGreaterThanOrEqual(0)
      expect(row).toBeLessThan(tier.rows)
      expect(d).toBeCloseTo(tier.setback + (row + 0.5) * tier.rowDepth)
    }
  })

  it('never puts two seats closer than one seat width in a row', () => {
    const oneRow = sideSeatMatrices({ ...tier, rows: 1 }, 105)
    const us = Array.from({ length: oneRow.length / MATRIX_SIZE }, (_, i) => seatPosition(oneRow, i)[0])
    for (let i = 1; i < us.length; i++) {
      expect(us[i] - us[i - 1]).toBeGreaterThanOrEqual(SEAT_WIDTH - 1e-6)
    }
  })

  it('leaves a 1 m aisle gap after every block of seats', () => {
    const oneRow = sideSeatMatrices({ ...tier, rows: 1, aisleEvery: 20 }, 105)
    const u = (i: number) => seatPosition(oneRow, i)[0]
    // seat 19 is the last of the first block, seat 20 the first of the next: 3 slots apart
    expect(u(20) - u(19)).toBeCloseTo(3 * SEAT_WIDTH)
  })

  it('builds valid matrices (identity rotation, w = 1)', () => {
    const matrices = sideSeatMatrices(tier, 68)
    expect(matrices[0]).toBe(1)
    expect(matrices[5]).toBe(1)
    expect(matrices[10]).toBe(1)
    expect(matrices[15]).toBe(1)
    expect(matrices[1]).toBe(0)
  })
})

describe('cornerSeatMatrices', () => {
  const corner = { ...tier, setback: 8 }

  it('draws exactly as many seats as the capacity counts, for many tier shapes', () => {
    const section = { id: 'c', placement: { kind: 'corner' as const, corner: 'ne' as const }, enabled: true }
    for (const setback of [0, 3, 8, 28.4, 60]) {
      for (const rows of [1, 10, 25]) {
        for (const aisleEvery of [5, 20]) {
          const t = { ...tier, setback, rows, aisleEvery }
          expect(cornerSeatMatrices(t).length / MATRIX_SIZE).toBe(sectionCapacity(section, t, spec.field))
        }
      }
    }
  })

  it('places seats on the arc at the middle of their step, inside the 90° quarter', () => {
    const matrices = cornerSeatMatrices(corner)
    for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
      const [x, y, z] = seatPosition(matrices, i)
      const row = Math.round((y - corner.baseHeight) / corner.riserHeight)
      expect(Math.hypot(x, z)).toBeCloseTo(corner.setback + (row + 0.5) * corner.rowDepth)
      expect(x).toBeGreaterThan(0)
      expect(z).toBeGreaterThan(0)
    }
  })

  it('turns every seat to face the field corner', () => {
    const matrices = cornerSeatMatrices(corner)
    for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
      const o = i * MATRIX_SIZE
      // The seat's back points along its local +Z, which the matrix turns into (m8, m10).
      const back = [matrices[o + 8], matrices[o + 10]]
      const [x, , z] = seatPosition(matrices, i)
      const outward = [x / Math.hypot(x, z), z / Math.hypot(x, z)]
      expect(back[0] * outward[0] + back[1] * outward[1]).toBeCloseTo(1)
    }
  })
})

describe('sectionSeatMatrices', () => {
  it('picks the side or corner layout from the placement', () => {
    const side = sectionSeatMatrices({ kind: 'side', side: 'east' }, tier, spec.field)
    const corner = sectionSeatMatrices({ kind: 'corner', corner: 'sw' }, tier, spec.field)
    expect(side).toEqual(sideSeatMatrices(tier, 105))
    expect(corner).toEqual(cornerSeatMatrices(tier))
  })
})
