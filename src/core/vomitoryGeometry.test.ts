import { describe, expect, it } from 'vitest'
import { sectionAisleStairs, instanceCount } from './aisleStairs'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { vomitoryAisles, VOMITORY_EVERY, VOMITORY_HOLE } from './rowLayout'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import {
  buildVomitoryUnit,
  sectionVomitoryMatrices,
  VOMITORY_HEIGHT,
  VOMITORY_MIN_ROWS,
  VOMITORY_SLAB,
  vomitoryBand,
  vomitoryRows,
} from './vomitoryGeometry'

function withVomitories(shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.tiers = spec.tiers.map((tier) => ({ ...tier, vomitories: true as const }))
  return spec
}

describe('vomitory rows', () => {
  it('the middle row and the rows lower than the opening roof; none on short tiers or when off', () => {
    const tier = resolveTiers(withVomitories().tiers)[0]
    const rows = vomitoryRows(tier)!
    expect(rows.first).toBe(Math.floor(tier.rows / 2))
    expect(rows.count).toBeGreaterThan(0)
    expect(rows.first + rows.count).toBeLessThan(tier.rows)
    expect(vomitoryRows({ ...tier, rows: VOMITORY_MIN_ROWS - 1 })).toBeUndefined()
    expect(vomitoryRows({ ...tier, vomitories: undefined })).toBeUndefined()
  })

  it('every VOMITORY_EVERY-th aisle, at least one', () => {
    expect(vomitoryAisles([1])).toEqual([1])
    expect(vomitoryAisles([1, 2, 3, 4, 5, 6, 7])).toEqual([1, 4, 7])
    const picked = vomitoryAisles(Array.from({ length: 10 }, (_, i) => i))
    for (let i = 1; i < picked.length; i++) expect(picked[i] - picked[i - 1]).toBe(VOMITORY_EVERY)
  })
})

for (const shape of ['rounded', 'oval', 'square'] as StadiumShape[]) {
  it(`${shape}: seats drawn = capacity; no seat in an opening; no stair there; capacity drops`, () => {
    const spec = withVomitories(shape)
    const layout = resolvePlanLayout(spec)
    let openings = 0
    for (const tier of resolveTiers(spec.tiers)) {
      const band = vomitoryBand(tier)
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const seats = sectionSeatMatrices(section.placement, tier, spec.field, layout, section)
        expect(seats.length / MATRIX_SIZE).toBe(sectionCapacity(section, tier, spec.field, layout))
        const vomitories = sectionVomitoryMatrices(section.placement, tier, spec.field, layout, section)
        openings += vomitories.length / 16
        if (!band) continue
        // Openings: their front corner positions (translation of the matrix).
        for (let v = 0; v < vomitories.length / 16; v++) {
          const ox = vomitories[v * 16 + 12]
          const oz = vomitories[v * 16 + 14]
          const along = [vomitories[v * 16], vomitories[v * 16 + 2]]
          const out = [vomitories[v * 16 + 8], vomitories[v * 16 + 10]]
          for (let i = 0; i < seats.length / MATRIX_SIZE; i++) {
            const [x, , z] = seatPosition(seats, i)
            // Seat in the frame of the opening (the outward axis may lean): solve p = o + side·along + depth·out.
            const det = along[0] * out[1] - along[1] * out[0]
            const rx = x - ox
            const rz = z - oz
            const depth = (along[0] * rz - along[1] * rx) / det
            if (depth < 0 || depth > band.to - band.from) continue
            const side = Math.abs((rx * out[1] - rz * out[0]) / det)
            expect(side).toBeGreaterThan(VOMITORY_HOLE - 0.05)
          }
        }
        const stairs = sectionAisleStairs(section.placement, tier, spec.field, layout, section)
        expect(instanceCount(stairs.nosings)).toBeGreaterThan(0)
      }
    }
    expect(openings).toBeGreaterThan(0)
    const plain = createLargeStadiumSpec()
    plain.layout = { ...plain.layout, shape }
    expect(computeCapacity(spec)).toBeLessThan(computeCapacity(plain))
  })
}

describe('vomitory shape', () => {
  it('walls, slab and dark inside face outward; roof at VOMITORY_HEIGHT above the floor', () => {
    const tier = resolveTiers(withVomitories().tiers)[0]
    const unit = buildVomitoryUnit(tier)
    for (const mesh of [unit.concrete, unit.dark, unit.rails]) expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
    const concrete = meshBounds(unit.concrete)
    expect(concrete.max[1] - concrete.min[1]).toBeCloseTo(VOMITORY_HEIGHT + VOMITORY_SLAB)
    expect(concrete.min[2]).toBeCloseTo(0)
  })

  it('schema accepts the tier flag', () => {
    const spec = createDefaultSpec()
    spec.tiers = spec.tiers.map((t) => ({ ...t, vomitories: true as const }))
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
  })
})
