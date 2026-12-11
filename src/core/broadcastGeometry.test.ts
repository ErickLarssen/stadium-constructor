import { describe, expect, it } from 'vitest'
import {
  BOOTH_HEIGHT,
  boothRows,
  broadcastGap,
  broadcastWidth,
  buildSectionBroadcastParts,
} from './broadcastGeometry'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { ROOF_CLEARANCE } from './roofGeometry'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'

const west = { kind: 'side', side: 'west' } as const

/** The big test stadium with booths at the top of the lower tier (and a tribune on the same side). */
function withBooths(shape: StadiumShape = 'rounded', booths = 8, tribune = false): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.tiers = spec.tiers.map((tier) =>
    tier.level === 0
      ? {
          ...tier,
          broadcast: { booths },
          sections: tier.sections.map((s) => (tribune && s.id === 'tier-0-west' ? { ...s, tribune: { width: 20 } } : s)),
        }
      : tier,
  )
  return spec
}

describe('booth rows and gap', () => {
  it('the booths take at least 2.5 m of back rows', () => {
    expect(boothRows({ rows: 25, rowDepth: 0.8 })).toBe(4) // 3.2 m
    expect(boothRows({ rows: 25, rowDepth: 0.85 })).toBe(3) // 2.55 m
    expect(boothRows({ rows: 2, rowDepth: 0.8 })).toBe(2)
  })

  it('only on the main side (west) of the tier with booths; booths + platform + an aisle each side', () => {
    const tier = resolveTiers(withBooths().tiers)[0]
    expect(broadcastGap(tier, { kind: 'side', side: 'east' })).toBeUndefined()
    const gap = broadcastGap(tier, west)!
    // A centered stretch: booths + platform + an aisle (1 m) each side.
    expect(gap.x).toEqual([-(broadcastWidth(8) / 2 + 1), broadcastWidth(8) / 2 + 1])
    expect(gap.from).toBeCloseTo(tierBackEdge(tier) - boothRows(tier) * tier.rowDepth)
  })
})

describe('seats under the booths', () => {
  for (const shape of ['rounded', 'oval'] as StadiumShape[]) {
    it(`${shape}: seats drawn = capacity, no seat under the booths, fewer seats than without booths`, () => {
      for (const tribune of [false, true]) {
        const spec = withBooths(shape, 12, tribune)
        const layout = resolvePlanLayout(spec)
        const tier = resolveTiers(spec.tiers)[0]
        const section = tier.sections.find((s) => s.id === 'tier-0-west')!
        const matrices = sectionSeatMatrices(west, tier, spec.field, layout, section)
        expect(matrices.length / MATRIX_SIZE).toBe(sectionCapacity(section, tier, spec.field, layout))
        // No seat in the back rows near the middle of the side (local x near 0).
        const gap = broadcastGap(tier, west)!
        for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
          const [x, , z] = seatPosition(matrices, i)
          if (z > gap.from && shape === 'rounded') expect(Math.abs(x)).toBeGreaterThan(broadcastWidth(12) / 2)
        }
        const plain = createLargeStadiumSpec()
        plain.layout = { ...plain.layout, shape }
        expect(computeCapacity(spec)).toBeLessThan(computeCapacity(plain))
        // Every section still matches.
        for (const s of tier.sections) {
          if (!isSectionBuilt(s, layout)) continue
          expect(sectionSeatMatrices(s.placement, tier, spec.field, layout, s).length / MATRIX_SIZE).toBe(
            sectionCapacity(s, tier, spec.field, layout),
          )
        }
      }
    })
  }
})

describe('booth geometry', () => {
  it('faces point outward; the booths stand on the top row and stay under the roof', () => {
    for (const shape of ['rounded', 'oval'] as StadiumShape[]) {
      const spec = withBooths(shape)
      const tier = resolveTiers(spec.tiers)[0]
      const parts = buildSectionBroadcastParts(west, tier, spec.field, resolvePlanLayout(spec))
      for (const part of [parts.structure, parts.glass, parts.camera]) expect(allTrianglesFaceTheirNormals(part)).toBe(true)
      const { max } = meshBounds(parts.structure)
      const top = tierTopHeight(tier)
      expect(max[1]).toBeGreaterThan(top + BOOTH_HEIGHT)
      expect(max[1]).toBeLessThan(top + ROOF_CLEARANCE)
      expect(meshBounds(parts.glass).min[1]).toBeCloseTo(top)
    }
  })

  it('the booth row is centered on the halfway line and as wide as the booths and the platform', () => {
    const spec = withBooths('rounded', 10)
    const tier = resolveTiers(spec.tiers)[0]
    const parts = buildSectionBroadcastParts(west, tier, spec.field)
    const t = sectionTransform(west, spec.field)
    const { min, max } = meshBounds(parts.structure)
    const a = applyTransform(t, [min[0], 0, min[2]])
    const b = applyTransform(t, [max[0], 0, max[2]])
    // West side: the row runs along the world X axis, centered at x = 0.
    expect((a[0] + b[0]) / 2).toBeCloseTo(0)
    expect(Math.abs(b[0] - a[0])).toBeCloseTo(broadcastWidth(10))
  })
})

describe('schema', () => {
  it('booths on one tier only, 4 to 20', () => {
    const spec = withBooths()
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    spec.tiers[1] = { ...spec.tiers[1], broadcast: { booths: 6 } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
    const one = createDefaultSpec()
    one.tiers[0] = { ...one.tiers[0], broadcast: { booths: 30 } }
    expect(stadiumSpecSchema.safeParse(one).success).toBe(false)
  })
})
