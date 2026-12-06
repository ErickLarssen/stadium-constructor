import { describe, expect, it } from 'vitest'
import { MAX_STEP_RISE, NOSING_THICKNESS, sectionAisleStairs, stepsPerRow, instanceCount } from './aisleStairs'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import type { StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, rowRise } from './tierLayout'
import { SEAT_WIDTH } from './constants'
import { legRow } from './rowLayout'

/** Center (x, y, z) and the sizes of instance k (columns are scaled axes). */
function box(matrices: Float32Array, k: number) {
  const m = matrices.subarray(k * MATRIX_SIZE, (k + 1) * MATRIX_SIZE)
  return {
    x: m[12],
    y: m[13],
    z: m[14],
    width: Math.hypot(m[0], m[2]),
    height: m[5],
    depth: Math.hypot(m[8], m[10]),
    along: [m[0] / Math.hypot(m[0], m[2]), m[2] / Math.hypot(m[0], m[2])] as [number, number],
  }
}

describe('aisle stairs basics', () => {
  it('steps of at most MAX_STEP_RISE', () => {
    expect(stepsPerRow(0)).toBe(1)
    expect(stepsPerRow(0.2)).toBe(1)
    expect(stepsPerRow(0.4)).toBe(2)
    expect(stepsPerRow(0.5)).toBe(3)
    for (const rise of [0.3, 0.45, 0.6, 0.8]) expect(rise / stepsPerRow(rise)).toBeLessThanOrEqual(MAX_STEP_RISE + 1e-9)
  })

  it('aisles only between two blocks of seats', () => {
    // 21 m line, 0.5 m seats = 42 slots; 10 seats + 2 aisle: aisles at slots 10-11, 22-23, 34-35.
    const leg = { kind: 'line' as const, start: [0, 0] as [number, number], end: [21, 0] as [number, number] }
    void leg
    // Aisle middles in meters: slots 10.5, 22.5 and 34.5, each 0.5 m wide, starting at 0.25.
    expect(legRow(21, SEAT_WIDTH, 10).aisles).toEqual([5.5, 11.5, 17.5])
  })
})

for (const shape of ['rounded', 'oval', 'square'] as StadiumShape[]) {
  describe(`aisle stairs, ${shape}`, () => {
    const spec = createLargeStadiumSpec()
    spec.layout = { ...spec.layout, shape }
    const layout = resolvePlanLayout(spec)
    const tiers = resolveTiers(spec.tiers)

    it('every section has stairs; no step lands on a seat; steps stay between two rows', () => {
      for (const tier of tiers) {
        for (const section of tier.sections) {
          if (!isSectionBuilt(section, layout)) continue
          const stairs = sectionAisleStairs(section.placement, tier, spec.field, layout, section)
          expect(instanceCount(stairs.nosings)).toBeGreaterThan(0)
          const seats = sectionSeatMatrices(section.placement, tier, spec.field, layout, section)
          // Seats by height (row), to compare each step with the seats of its own row.
          const byRow = new Map<number, [number, number][]>()
          for (let i = 0; i < seats.length / MATRIX_SIZE; i++) {
            const [x, y, z] = seatPosition(seats, i)
            const key = Math.round(y * 1000)
            if (!byRow.has(key)) byRow.set(key, [])
            byRow.get(key)!.push([x, z])
          }
          for (let k = 0; k < instanceCount(stairs.nosings); k++) {
            const nosing = box(stairs.nosings, k)
            // The nosing of a row's own floor: at the height of the seats of that row.
            const rowSeats = byRow.get(Math.round((nosing.y - NOSING_THICKNESS / 2) * 1000))
            if (!rowSeats) continue
            for (const [x, z] of rowSeats) {
              // Seats are at the middle of the row, the nosing at its front: compare along the row only.
              const along = Math.abs((x - nosing.x) * nosing.along[0] + (z - nosing.z) * nosing.along[1])
              // Only seats right next to this stair (a curved row turns away farther on).
              if (Math.hypot(x - nosing.x, z - nosing.z) > 3) continue
              // A seat is 0.5 m wide or more: its edge must not reach into the stair.
              expect(along).toBeGreaterThan(nosing.width / 2 + 0.2)
            }
          }
          for (let k = 0; k < instanceCount(stairs.steps); k++) {
            const step = box(stairs.steps, k)
            expect(step.height).toBeGreaterThan(0)
            expect(step.height).toBeLessThan(rowRise(tier, tier.rows - 1) + 1e-6)
          }
        }
      }
    })
  })
}

describe('aisle stairs and gaps', () => {
  it('no stairs where the TV booths take the row', () => {
    const spec = createLargeStadiumSpec()
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers.map((t) => (t.level === 0 ? { ...t, broadcast: { booths: 20 } } : t)))[0]
    const west = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
    const stairs = sectionAisleStairs(west.placement, tier, spec.field, layout, west)
    const lastRowY = tier.baseHeight + rowRise(tier, tier.rows - 1)
    for (let k = 0; k < instanceCount(stairs.nosings); k++) {
      const n = box(stairs.nosings, k)
      // In the last row, nothing in the middle (booths 20 x 2.5 + 4 m wide).
      if (Math.abs(n.y - NOSING_THICKNESS / 2 - lastRowY) < 1e-3) expect(Math.abs(n.x)).toBeGreaterThan(25)
    }
  })
})
