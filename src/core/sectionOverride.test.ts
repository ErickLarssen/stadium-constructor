import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { checkFeasibility } from './feasibility'
import { stadiumRoofSpans } from './roofGeometry'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { activeOverride, applyOverride, isCornerBlockedByOverride, isTopAtSide, sidesWithOverrides } from './sectionOverride'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, placementKey, stadiumSpecSchema, type SectionOverride, type StadiumSpec } from './spec'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt, tierBackEdge, tierTopHeight } from './tierLayout'

const EAST = { kind: 'side', side: 'east' } as const
const WEST = { kind: 'side', side: 'west' } as const

/** The spec with an override on one side of one tier. */
function withOverride(spec: StadiumSpec, tierId: string, side: string, override: SectionOverride): StadiumSpec {
  return {
    ...spec,
    tiers: spec.tiers.map((tier) =>
      tier.id !== tierId
        ? tier
        : { ...tier, sections: tier.sections.map((s) => (placementKey(s.placement) === side ? { ...s, override } : s)) },
    ),
  }
}

/** The top tier of the large test stadium (nothing rests on it). */
function topTierId(spec: StadiumSpec): string {
  return [...spec.tiers].sort((a, b) => b.level - a.level)[0].id
}

function drawnSeats(spec: StadiumSpec): number {
  const layout = resolvePlanLayout(spec)
  let drawn = 0
  for (const tier of resolveTiers(spec.tiers)) {
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      const own = tierAt(tier, section.placement)
      const seats = sectionSeatMatrices(section.placement, own, spec.field, layout).length / MATRIX_SIZE
      expect(seats).toBe(sectionCapacity(section, own, spec.field, layout))
      drawn += seats
    }
  }
  return drawn
}

describe('section override (phase 26, step 1)', () => {
  it('without overrides, every tier resolves to the same objects as before', () => {
    for (const template of STADIUM_TEMPLATES) {
      const spec = createFromTemplate(template.id)
      for (const tier of resolveTiers(spec.tiers)) {
        expect(tier.at).toBeUndefined()
        for (const section of tier.sections) expect(tierAt(tier, section.placement)).toBe(tier)
      }
    }
  })

  it('applyOverride changes only what the side lists', () => {
    const tier = createDefaultSpec().tiers[0]
    expect(applyOverride(tier, undefined)).toBe(tier)
    expect(applyOverride(tier, {})).toBe(tier)
    const own = applyOverride(tier, { rows: 30, setback: 12 })
    expect(own).toEqual({ ...tier, rows: 30, setback: 12 })
  })

  it('a side with its own rows, rake and setback is drawn with them, and the rest of the tier is not', () => {
    const base = createLargeStadiumSpec()
    const top = topTierId(base)
    const spec = withOverride(base, top, 'east', { rows: 8, rake: 'progressive', topRiserHeight: 0.7, setback: 3 })
    const tier = resolveTiers(spec.tiers).find((t) => t.id === top)!
    const plain = resolveTiers(base.tiers).find((t) => t.id === top)!
    const east = tierAt(tier, EAST)
    expect(east.rows).toBe(8)
    expect(east.rake).toBe('progressive')
    expect(east.setback).toBeGreaterThan(plain.setback) // upper tier: 3 m behind the tier below instead of the tier's gap
    expect(tierAt(tier, WEST).rows).toBe(plain.rows)
    expect(tierAt(tier, WEST).setback).toBe(plain.setback)
  })

  it('seats drawn = capacity with different sides, in every shape', () => {
    for (const shape of ['rounded', 'rectangular', 'square', 'oval'] as const) {
      let spec = createLargeStadiumSpec()
      spec = { ...spec, layout: { ...spec.layout, shape } }
      const top = topTierId(spec)
      spec = withOverride(spec, top, 'east', { rows: 10, setback: 2 })
      spec = withOverride(spec, top, 'north', { rows: 6, rake: 'cvalue', cValue: 120 })
      expect(drawnSeats(spec)).toBe(computeCapacity(spec))
    }
  })

  it('a single tier stadium can change its lower tier sides too', () => {
    const base = createDefaultSpec()
    const spec = withOverride(base, base.tiers[0].id, 'west', { rows: base.tiers[0].rows + 10, setback: base.tiers[0].setback + 4 })
    expect(computeCapacity(spec)).toBeGreaterThan(0)
    expect(drawnSeats(spec)).toBe(computeCapacity(spec))
  })

  it('rule 1: an override only counts on the top tier at that side', () => {
    const base = createLargeStadiumSpec()
    const lower = base.tiers.find((t) => t.level === 0)!
    const spec = withOverride(base, lower.id, 'east', { rows: 5 })
    const tiers = spec.tiers
    const tier = tiers.find((t) => t.id === lower.id)!
    expect(isTopAtSide(tiers, tier, 'east')).toBe(false)
    expect(activeOverride(tiers, tier, 'east')).toBeUndefined()
    expect(computeCapacity(spec)).toBe(computeCapacity(base))
    // With the tiers above turned off at the east side, it counts.
    const alone = {
      ...spec,
      tiers: spec.tiers.map((t) =>
        t.level === 0 ? t : { ...t, sections: t.sections.map((s) => (placementKey(s.placement) === 'east' ? { ...s, enabled: false } : s)) },
      ),
    }
    expect(activeOverride(alone.tiers, alone.tiers.find((t) => t.id === lower.id)!, 'east')).toEqual({ rows: 5 })
  })

  it('rule 2: the corners next to a different side are not built (only in that tier)', () => {
    const base = createLargeStadiumSpec()
    const top = topTierId(base)
    const spec = withOverride(base, top, 'east', { rows: 10 })
    expect(sidesWithOverrides(spec.tiers)).toEqual(['east'])
    const tier = spec.tiers.find((t) => t.id === top)!
    expect(isCornerBlockedByOverride(spec.tiers, tier, { kind: 'corner', corner: 'ne' })).toBe(true)
    expect(isCornerBlockedByOverride(spec.tiers, tier, { kind: 'corner', corner: 'se' })).toBe(true)
    expect(isCornerBlockedByOverride(spec.tiers, tier, { kind: 'corner', corner: 'nw' })).toBe(false)
    const resolved = resolveTiers(spec.tiers)
    const enabled = (id: string, key: string) => resolved.find((t) => t.id === id)!.sections.find((s) => placementKey(s.placement) === key)!.enabled
    expect(enabled(top, 'ne')).toBe(false)
    expect(enabled(top, 'nw')).toBe(base.tiers.find((t) => t.id === top)!.sections.find((s) => placementKey(s.placement) === 'nw')!.enabled)
    const lower = base.tiers.find((t) => t.level === 0)!
    expect(enabled(lower.id, 'ne')).toBe(true)
  })

  it('the roof over a deeper side follows that side', () => {
    const base = createLargeStadiumSpec()
    base.roof = { ...base.roof, coverage: 'full' }
    const top = topTierId(base)
    const plain = resolveTiers(base.tiers).find((t) => t.id === top)!
    const spec = withOverride(base, top, 'east', { rows: plain.rows + 10 })
    const layout = resolvePlanLayout(spec)
    const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
    const span = (side: string) => spans.find((s) => placementKey(s.placement) === side)!.span
    const east = tierAt(resolveTiers(spec.tiers).find((t) => t.id === top)!, EAST)
    expect(span('east').dBack).toBeCloseTo(tierBackEdge(east))
    expect(span('east').standTop).toBeCloseTo(tierTopHeight(east))
    expect(span('west').dBack).toBeCloseTo(tierBackEdge(plain))
  })

  it('the slope warning points at the side that is too steep', () => {
    const base = createLargeStadiumSpec()
    const top = topTierId(base)
    const spec = withOverride(base, top, 'east', { rake: 'constant', riserHeight: 0.7 })
    const slope = checkFeasibility(spec).find((r) => r.id === 'slope' && r.target?.tierId === top)
    expect(slope?.target?.placement).toEqual(EAST)
  })

  it('the file keeps the override and checks its limits', () => {
    const base = createDefaultSpec()
    const spec = withOverride(base, base.tiers[0].id, 'east', { rows: 30, rake: 'cvalue', cValue: 100, setback: 6 })
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withOverride(base, base.tiers[0].id, 'east', { rows: 0 })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withOverride(base, base.tiers[0].id, 'east', { cValue: 200 })).success).toBe(false)
  })
})
