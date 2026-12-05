import { describe, expect, it } from 'vitest'
import { BOX_WIDTH, boxCountAlong, boxSectionIds, buildSectionBoxParts, glassDistance, tierBoxCounts } from './boxGeometry'
import { computeCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumSpec, type TierBoxes } from './spec'
import { buildSectionGeometry, buildStandColumns } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { BOX_CLEAR_HEIGHT, BOX_MIN_GAP, resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'

/** The big test stadium with boxes under the middle tier. */
function withBoxes(boxes: TierBoxes, baseHeight?: number): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.tiers = spec.tiers.map((tier) => (tier.level === 1 ? { ...tier, boxes, ...(baseHeight ? { baseHeight } : {}) } : tier))
  return spec
}

const east = { kind: 'side', side: 'east' } as const

describe('box band (resolveTiers)', () => {
  it('sits right behind the last row below, floor at its top step, 3 m high, 4 m gap at least', () => {
    const spec = withBoxes({ style: 'glass', placement: 'sides' }, 2)
    const [lower, middle] = resolveTiers(spec.tiers)
    const band = middle.boxBand!
    expect(band.from).toBeCloseTo(tierBackEdge(lower))
    expect(band.floor).toBeCloseTo(tierTopHeight(lower))
    expect(band.ceiling - band.floor).toBe(BOX_CLEAR_HEIGHT)
    expect(middle.baseHeight - tierTopHeight(lower)).toBeGreaterThanOrEqual(BOX_MIN_GAP)
  })

  it('no band when the tier above is too shallow for a box', () => {
    const spec = withBoxes({ style: 'glass', placement: 'sides' })
    spec.tiers = spec.tiers.map((tier) => (tier.level === 1 ? { ...tier, rows: 3 } : tier))
    expect(resolveTiers(spec.tiers)[1].boxBand).toBeUndefined()
  })

  it('the tier above stops at the box ceiling over the band (room for the boxes), and stands on the ground behind it', () => {
    const middle = resolveTiers(withBoxes({ style: 'glass', placement: 'sides' }).tiers)[1]
    const band = middle.boxBand!
    for (const column of buildStandColumns(middle)) {
      if (column.dStart >= band.from && column.dEnd <= band.to) expect(column.bottom).toBeGreaterThanOrEqual(band.ceiling)
      if (column.dStart >= band.to) expect(column.bottom).toBe(0)
    }
  })
})

describe('box geometry', () => {
  for (const style of ['glass', 'balcony', 'recessed'] as const) {
    it(`${style}: faces point outward, glass inside the band`, () => {
      const spec = withBoxes({ style, placement: 'all' })
      const layout = resolvePlanLayout(spec)
      const middle = resolveTiers(spec.tiers)[1]
      const band = middle.boxBand!
      for (const placement of [east, { kind: 'corner', corner: 'ne' } as const]) {
        const parts = buildSectionBoxParts(placement, band, spec.field, layout)
        expect(allTrianglesFaceTheirNormals(parts.room)).toBe(true)
        expect(allTrianglesFaceTheirNormals(parts.glass)).toBe(true)
        expect(allTrianglesFaceTheirNormals(parts.parapet)).toBe(true)
        expect(parts.parapet.positions.length > 0).toBe(style === 'balcony')
        const { min, max } = meshBounds(parts.glass)
        expect(min[1]).toBeCloseTo(band.floor)
        expect(max[1]).toBeCloseTo(band.ceiling)
      }
      expect(glassDistance(band)).toBeGreaterThan(band.from)
      expect(glassDistance(band)).toBeLessThan(band.to)
      // The stand of a section with boxes is still a closed, outward-facing shape.
      expect(allTrianglesFaceTheirNormals(buildSectionGeometry(east, middle, spec.field, layout))).toBe(true)
    })
  }

  it('one box every 4 m of glass: 26 along a 105 m side', () => {
    const spec = withBoxes({ style: 'glass', placement: 'sides' })
    const band = resolveTiers(spec.tiers)[1].boxBand!
    const path = sectionPlan(east, resolvePlanLayout(spec), spec.field).path
    expect(boxCountAlong(band, path)).toBe(Math.floor(spec.field.length / BOX_WIDTH))
  })
})

describe('which sections get boxes', () => {
  it('"sides" = only east and west; "all" = every built section with the tier below under it', () => {
    const sides = withBoxes({ style: 'glass', placement: 'sides' })
    const layout = resolvePlanLayout(sides)
    const idsSides = boxSectionIds(resolveTiers(sides.tiers), layout)
    expect([...idsSides].sort()).toEqual(['tier-1-east', 'tier-1-west'])
    const all = withBoxes({ style: 'glass', placement: 'all' })
    const idsAll = boxSectionIds(resolveTiers(all.tiers), resolvePlanLayout(all))
    expect(idsAll.size).toBe(8)
  })

  it('no boxes where the tier below is off', () => {
    const spec = withBoxes({ style: 'glass', placement: 'sides' })
    spec.tiers = spec.tiers.map((tier) =>
      tier.level === 0 ? { ...tier, sections: tier.sections.map((s) => (s.id === 'tier-0-east' ? { ...s, enabled: false } : s)) } : tier,
    )
    const ids = boxSectionIds(resolveTiers(spec.tiers), resolvePlanLayout(spec))
    expect([...ids]).toEqual(['tier-1-west'])
  })

  it('counts the boxes per tier, and boxes do not change the seat capacity', () => {
    const spec = withBoxes({ style: 'balcony', placement: 'sides' })
    expect(tierBoxCounts(spec, resolvePlanLayout(spec))).toEqual({ 'tier-1': 2 * Math.floor(spec.field.length / BOX_WIDTH) })
    const plain = createLargeStadiumSpec()
    plain.tiers = plain.tiers.map((tier) => (tier.level === 1 ? { ...tier, baseHeight: Math.max(tier.baseHeight, BOX_MIN_GAP) } : tier))
    expect(computeCapacity(spec)).toBe(computeCapacity(plain))
  })
})

describe('schema', () => {
  it('refuses boxes on the lower tier', () => {
    const spec = createDefaultSpec()
    spec.tiers[0] = { ...spec.tiers[0], boxes: { style: 'glass', placement: 'sides' } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })
})
