// Phase 26, step 3: an override on a lower tier, with the tiers above standing on it.
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { stadiumRoofSpans } from './roofGeometry'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { placementKey, type Corner, type SectionOverride, type StadiumShape, type StadiumSpec } from './spec'
import { buildStepProfile } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { CORNER_SIDES, resolveTiers, tierAt, tierBackEdge, tierTopHeight, type ResolvedTier } from './tierLayout'
import { vomitoryBand } from './vomitoryGeometry'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'oval']
const CORNERS: Corner[] = ['ne', 'nw', 'sw', 'se']
const EAST = { kind: 'side', side: 'east' } as const

function withOverrides(spec: StadiumSpec, tierId: string, overrides: Record<string, SectionOverride>): StadiumSpec {
  return {
    ...spec,
    tiers: spec.tiers.map((tier) =>
      tier.id !== tierId
        ? tier
        : { ...tier, sections: tier.sections.map((s) => (overrides[placementKey(s.placement)] ? { ...s, override: overrides[placementKey(s.placement)] } : s)) },
    ),
  }
}

/**
 * Large stadium (3 tiers) with every tier different somewhere:
 * lower tier deeper at the east and shorter at the west; middle tier hanging over the lower one, with
 * boxes, and steeper at the north; top tier shorter at the south.
 */
function stackStadium(shape: StadiumShape = 'rounded'): StadiumSpec {
  let spec = createLargeStadiumSpec()
  spec = {
    ...spec,
    layout: { ...spec.layout, shape },
    tiers: spec.tiers.map((t) => (t.level === 1 ? { ...t, setback: -4, boxes: { style: 'glass' as const, placement: 'all' as const } } : t)),
  }
  spec = withOverrides(spec, 'tier-0', { east: { rows: 35 }, west: { rows: 15, setback: 4 } })
  spec = withOverrides(spec, 'tier-1', { north: { rake: 'progressive', topRiserHeight: 0.7 } })
  spec = withOverrides(spec, 'tier-2', { south: { rows: 12 } })
  return spec
}

const byId = (tiers: ResolvedTier[], id: string) => tiers.find((t) => t.id === id)!

function drawnSeats(spec: StadiumSpec): number {
  const layout = resolvePlanLayout(spec)
  let drawn = 0
  for (const tier of resolveTiers(spec.tiers)) {
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout).length / MATRIX_SIZE
    }
  }
  return drawn
}

describe('tiers above a different side (phase 26, step 3)', () => {
  it('an override on the lower tier counts, and the tiers above stand on it at that side', () => {
    const base = createLargeStadiumSpec()
    const spec = withOverrides(base, 'tier-0', { east: { rows: 35 } })
    const tiers = resolveTiers(spec.tiers)
    const plain = resolveTiers(base.tiers)
    const lowerEast = tierAt(byId(tiers, 'tier-0'), EAST)
    expect(lowerEast.rows).toBe(35)
    for (const id of ['tier-1', 'tier-2']) {
      const here = tierAt(byId(tiers, id), EAST)
      const usual = byId(plain, id)
      const below = id === 'tier-1' ? lowerEast : tierAt(byId(tiers, 'tier-1'), EAST)
      const usualBelow = id === 'tier-1' ? byId(plain, 'tier-0') : byId(plain, 'tier-1')
      // Same place relative to the tier below as on a plain side: right behind it, the same gap above it.
      expect(here.setback - tierBackEdge(below)).toBeCloseTo(usual.setback - tierBackEdge(usualBelow), 9)
      expect(here.baseHeight - tierTopHeight(below)).toBeCloseTo(usual.baseHeight - tierTopHeight(usualBelow), 9)
      expect(here.setback).toBeGreaterThan(usual.setback)
      // The other straight sides are untouched; the corners next to the (deeper) east go on with it.
      expect(tierAt(byId(tiers, id), { kind: 'side', side: 'west' })).toBe(byId(tiers, id))
      expect(tierAt(byId(tiers, id), { kind: 'corner', corner: 'ne' })).toBe(here)
      expect(tierAt(byId(tiers, id), { kind: 'corner', corner: 'nw' })).toBe(byId(tiers, id))
    }
    expect(computeCapacity(spec)).toBeGreaterThan(computeCapacity(base))
  })

  it.each(SHAPES)('drawn seats = capacity with every tier different somewhere (%s)', (shape) => {
    const spec = stackStadium(shape)
    expect(drawnSeats(spec)).toBe(computeCapacity(spec))
  })

  it.each(SHAPES)('every corner goes on with one of its two sides, the same one in every tier (%s)', (shape) => {
    const tiers = resolveTiers(stackStadium(shape).tiers)
    for (const corner of CORNERS) {
      const placement = { kind: 'corner', corner } as const
      const copies = CORNER_SIDES[corner].filter((side) =>
        tiers.every((tier) => tierAt(tier, placement) === tierAt(tier, { kind: 'side', side })),
      )
      expect(copies.length).toBeGreaterThan(0)
    }
    // The east (35 rows) is deeper than the north and the south: its corners go on with it.
    for (const tier of tiers) {
      expect(tierAt(tier, { kind: 'corner', corner: 'ne' })).toBe(tierAt(tier, EAST))
      expect(tierAt(tier, { kind: 'corner', corner: 'se' })).toBe(tierAt(tier, EAST))
    }
  })

  it.each(SHAPES)('every row of every section is level: all its seats at the height of its step (%s)', (shape) => {
    const spec = stackStadium(shape)
    const layout = resolvePlanLayout(spec)
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const own = tierAt(tier, section.placement)
        const heights = buildStepProfile(own).map((step) => step.y)
        const matrices = sectionSeatMatrices(section.placement, own, spec.field, layout)
        for (let k = 0; k < matrices.length / MATRIX_SIZE; k++) {
          const y = matrices[k * MATRIX_SIZE + 13]
          expect(Math.min(...heights.map((h) => Math.abs(h - y)))).toBeLessThan(1e-3)
        }
      }
    }
  })

  it('boxes, vomitories and the roof follow the side where the tier below changed', () => {
    const base = stackStadium()
    const spec = {
      ...base,
      tiers: base.tiers.map((t) => (t.level === 1 ? { ...t, vomitories: true as const } : t)),
      roof: { ...base.roof, coverage: 'full' as const },
    }
    const tiers = resolveTiers(spec.tiers)
    const lowerEast = tierAt(byId(tiers, 'tier-0'), EAST)
    const middleEast = tierAt(byId(tiers, 'tier-1'), EAST)
    // The boxes start right behind the deeper lower tier, under the middle tier.
    expect(middleEast.boxBand?.from).toBeCloseTo(tierBackEdge(lowerEast), 9)
    expect(middleEast.boxBand?.floor).toBeCloseTo(tierTopHeight(lowerEast), 9)
    // The vomitories of the middle tier are cut where its rows are at that side.
    const band = vomitoryBand(middleEast)
    expect(band).toBeDefined()
    expect(band!.from).toBeGreaterThanOrEqual(middleEast.setback - 1e-9)
    expect(band!.to).toBeLessThanOrEqual(tierBackEdge(middleEast) + 1e-9)
    // The roof reaches the front of the lowest tier there and starts at the back of the top one.
    const span = stadiumRoofSpans(tiers, spec.roof, resolvePlanLayout(spec)).find((s) => placementKey(s.placement) === 'east')!.span
    const plain = stadiumRoofSpans(resolveTiers(createLargeStadiumSpec().tiers), spec.roof, resolvePlanLayout(spec)).find(
      (s) => placementKey(s.placement) === 'east',
    )!.span
    expect(span).not.toEqual(plain)
    expect(JSON.stringify(span)).not.toMatch(/NaN|null/)
  })
})
