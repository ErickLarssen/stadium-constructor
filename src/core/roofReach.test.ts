import { describe, expect, it } from 'vitest'
import { PARTIAL_ROOF_FRACTION, ROOF_FRONT_OVERHANG, roofSpan, stadiumRoofSpans } from './roofGeometry'
import { createDefaultSpec, stadiumSpecSchema } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierBackEdge } from './tierLayout'

// The large test stadium has 3 tiers (lower, middle, upper).
const tiers = resolveTiers(createLargeStadiumSpec().tiers)
const byLevel = [...tiers].sort((a, b) => a.level - b.level)
const east = { kind: 'side', side: 'east' } as const

describe('roof per tier (reach)', () => {
  it('reaches the front of the chosen top tiers; the back stays the same', () => {
    const all = roofSpan(tiers, east, 'full')!
    const upper = roofSpan(tiers, east, 'full', 'rounded', 1)!
    const two = roofSpan(tiers, east, 'full', 'rounded', 2)!
    expect(all.dFront).toBeCloseTo(Math.max(0, byLevel[0].setback - ROOF_FRONT_OVERHANG))
    expect(upper.dFront).toBeCloseTo(byLevel[2].setback - ROOF_FRONT_OVERHANG)
    expect(two.dFront).toBeCloseTo(byLevel[1].setback - ROOF_FRONT_OVERHANG)
    for (const span of [upper, two]) {
      expect(span.dBack).toBe(all.dBack)
      expect(span.heightBack).toBe(all.heightBack)
    }
    expect(upper.dFront).toBeGreaterThan(two.dFront)
    expect(two.dFront).toBeGreaterThan(all.dFront)
  })

  it('partial covers the back half of the reached tiers', () => {
    const full = roofSpan(tiers, east, 'full', 'rounded', 1)!
    const partial = roofSpan(tiers, east, 'partial', 'rounded', 1)!
    expect(partial.dFront).toBeCloseTo(full.dBack - (full.dBack - full.dFront) * PARTIAL_ROOF_FRACTION)
  })

  it('a section without the top tiers is covered over its outermost tier', () => {
    const spec = createLargeStadiumSpec()
    // Turn the upper tier off on the east side.
    spec.tiers = spec.tiers.map((tier) =>
      tier.level === 2 ? { ...tier, sections: tier.sections.map((s) => (s.id.endsWith('east') ? { ...s, enabled: false } : s)) } : tier,
    )
    const resolved = resolveTiers(spec.tiers)
    const middle = resolved.find((tier) => tier.level === 1)!
    const span = roofSpan(resolved, east, 'full', 'rounded', 1)!
    expect(span.dBack).toBeCloseTo(tierBackEdge(middle))
    expect(span.dFront).toBeCloseTo(middle.setback - ROOF_FRONT_OVERHANG)
  })

  it('stadiumRoofSpans uses roof.reach', () => {
    const all = stadiumRoofSpans(tiers, { coverage: 'full' })
    const upper = stadiumRoofSpans(tiers, { coverage: 'full', reach: 1 })
    expect(upper).toHaveLength(all.length)
    upper.forEach(({ span }, i) => expect(span.dFront).toBeGreaterThan(all[i].span.dFront))
  })

  it('schema: 1 or 2, optional', () => {
    const s = createDefaultSpec()
    s.roof = { ...s.roof, reach: 1 }
    expect(stadiumSpecSchema.safeParse(s).success).toBe(true)
    s.roof = { ...s.roof, reach: 3 }
    expect(stadiumSpecSchema.safeParse(s).success).toBe(false)
  })
})
