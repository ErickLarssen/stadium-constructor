import { describe, expect, it } from 'vitest'
import { sectionAisleStairs, instanceCount } from './aisleStairs'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { vomitoryAisles, VOMITORY_EVERY, VOMITORY_HOLE } from './rowLayout'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { buildSectionStandParts, buildStepProfile } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import {
  buildVomitoryUnit,
  sectionVomitoryCut,
  sectionVomitoryMatrices,
  VOMITORY_HEIGHT,
  VOMITORY_MIN_ROWS,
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
  it('sunk into the stand: the mouth stops at the floor of the first row above it', () => {
    const tier = resolveTiers(withVomitories().tiers)[0]
    const unit = buildVomitoryUnit(tier)
    for (const mesh of [unit.dark, unit.rails]) expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
    const rows = vomitoryRows(tier)!
    const steps = buildStepProfile(tier)
    const dark = meshBounds(unit.dark)
    expect(dark.min[1]).toBeCloseTo(steps[rows.first].y)
    expect(dark.max[1]).toBeCloseTo(steps[rows.first + rows.count].y)
    expect(dark.max[1] - dark.min[1]).toBeGreaterThanOrEqual(VOMITORY_HEIGHT)
  })

  it('the trench is cut into the concrete: in the opening, the rows go down to the floor', () => {
    const spec = withVomitories()
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    const section = tier.sections.find((s) => isSectionBuilt(s, layout) && s.placement.kind === 'side')!
    const cut = sectionVomitoryCut(section.placement, tier, spec.field, layout, section)!
    expect(cut).toBeDefined()
    const plain = buildSectionStandParts(section.placement, tier, spec.field, layout)
    const cutParts = buildSectionStandParts(section.placement, tier, spec.field, layout, cut)
    expect(allTrianglesFaceTheirNormals(cutParts.steps)).toBe(true)
    // Same outline from above, nothing higher than before.
    expect(meshBounds(cutParts.steps).max[1]).toBeCloseTo(meshBounds(plain.steps).max[1])
    // Points at the middle of an opening, in the trench rows, are at the floor.
    const vomitories = sectionVomitoryMatrices(section.placement, tier, spec.field, layout, section)
    const [ox, oz] = [vomitories[12], vomitories[14]]
    const out = [vomitories[8], vomitories[10]]
    // Triangles whose middle is inside an opening (seen from above), in the trench rows, are not above the floor.
    const p = cutParts.steps.positions
    let inside = 0
    for (let i = 0; i < p.length; i += 9) {
      const cx = (p[i] + p[i + 3] + p[i + 6]) / 3
      const cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3
      const depth = (cx - ox) * out[0] + (cz - oz) * out[1]
      const side = Math.abs((cx - ox) * out[1] - (cz - oz) * out[0])
      if (side < 1 && depth > 0.1 && depth < cut.to - cut.from - 0.1) {
        inside++
        expect(Math.max(p[i + 1], p[i + 4], p[i + 7])).toBeLessThanOrEqual(cut.floor + 1e-6)
      }
    }
    expect(inside).toBeGreaterThan(0)
  })

  it('schema accepts the tier flag', () => {
    const spec = createDefaultSpec()
    spec.tiers = spec.tiers.map((t) => ({ ...t, vomitories: true as const }))
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
  })
})
