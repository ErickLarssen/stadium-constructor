import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { checkFeasibility } from './feasibility'
import { hasFrontRing, narrowestRing, upgradeFrontRing, withFrontRing, withFrontRingSetback } from './frontRing'
import { hasTrack } from './ovalLayout'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, createTierSections, type SectionPlacement, stadiumSpecSchema, type StadiumSpec } from './spec'
import { STADIUM_TEMPLATES } from './templates'
import { resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'
import { specFromJson, specToJson } from '../persistence/specJson'

/** An oval stadium with the track on and all 8 sections of the lower tier. */
function ovalWithTrack(): StadiumSpec {
  const spec = createDefaultSpec()
  spec.layout = { ...spec.layout, shape: 'oval', track: { ...spec.layout.track, enabled: true } }
  spec.tiers = [{ ...spec.tiers[0], sections: createTierSections('tier-0', true, true) }]
  return spec
}

/** The Olympic template (two rings, oval with the track). */
function olympic(): StadiumSpec {
  return STADIUM_TEMPLATES.find((template) => template.id === 'olympic')!.create()
}

const EAST: SectionPlacement = { kind: 'side', side: 'east' }
const NORTH: SectionPlacement = { kind: 'side', side: 'north' }
const NE: SectionPlacement = { kind: 'corner', corner: 'ne' }

describe('withFrontRing (the remodeled lower ring, phase 42)', () => {
  it('takes the track out, keeps the old lower tier and gives everything back when off', () => {
    const start = ovalWithTrack()
    const spec = withFrontRing(start, true)
    expect(spec.layout.track.enabled).toBe(false)
    expect(hasTrack(spec)).toBe(false)
    expect(hasFrontRing(spec)).toBe(true)
    expect(spec.layout.frontRing?.lift).toBe(0)
    expect(spec.layout.frontRing?.oval?.rows).toBe(start.tiers[0].rows)
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(withFrontRing(spec, false)).toEqual(start)
  })

  it('only applies to an oval with the track on', () => {
    const rounded = createDefaultSpec()
    expect(withFrontRing(rounded, true)).toBe(rounded)
    const noTrack = { ...ovalWithTrack(), layout: { ...ovalWithTrack().layout, track: { ...ovalWithTrack().layout.track, enabled: false } } }
    expect(withFrontRing(noTrack, true)).toBe(noTrack)
    expect(withFrontRing(noTrack, false)).toBe(noTrack)
  })

  it('is ONE ring: more rows in the lower tier, the top at the same height, the upper tier where it was', () => {
    const start = olympic()
    const spec = withFrontRing(start, true)
    expect(spec.tiers).toHaveLength(start.tiers.length)
    const [oldLower, oldUpper] = resolveTiers(start.tiers)
    const [lower, upper] = resolveTiers(spec.tiers)
    expect(lower.rows).toBeGreaterThan(oldLower.rows)
    expect(tierTopHeight(lower)).toBeCloseTo(tierTopHeight(oldLower), 3)
    expect(upper.baseHeight).toBeCloseTo(oldUpper.baseHeight, 3)
    // The upper tier is drawn on the same oval as before, at every row.
    const oldLayout = resolvePlanLayout(start)
    const layout = resolvePlanLayout(spec)
    for (const placement of [EAST, NORTH, NE]) {
      for (const d of [upper.setback, tierBackEdge(upper)]) {
        const oldD = d - tierBackEdge(lower) + tierBackEdge(oldLower)
        const now = sectionPlan(placement, layout, spec.field).path(d)
        const before = sectionPlan(placement, oldLayout, start.field).path(oldD)
        now.forEach((point, k) => {
          expect(point[0]).toBeCloseTo(before[k][0], 6)
          expect(point[1]).toBeCloseTo(before[k][1], 6)
        })
      }
    }
  })

  it('adds places over the oval with the track', () => {
    for (const start of [olympic(), ovalWithTrack()]) {
      expect(computeCapacity(withFrontRing(start, true))).toBeGreaterThan(computeCapacity(start))
    }
  })
})

describe('the plan of the remodeled ring', () => {
  const spec = withFrontRing(olympic(), true)
  const layout = resolvePlanLayout(spec)
  const lower = spec.tiers.find((tier) => tier.level === 0)!
  const front = lower.setback
  const end = tierBackEdge(lower)

  it('the first row follows the field: straight along the sides, a quarter circle at the corners', () => {
    for (const placement of [EAST, NORTH]) {
      for (const [, z] of sectionPlan(placement, layout, spec.field).path(front)) expect(z).toBeCloseTo(front, 6)
    }
    for (const [x, z] of sectionPlan(NE, layout, spec.field).path(front)) expect(Math.hypot(x, z)).toBeCloseTo(front, 2)
  })

  it('the last row is the old oval, where the old lower tier ended', () => {
    const oldLayout = resolvePlanLayout(olympic())
    const oldBack = spec.layout.frontRing!.oval!.setback + spec.layout.frontRing!.oval!.rows * lower.rowDepth
    for (const placement of [EAST, NORTH, NE]) {
      const now = sectionPlan(placement, layout, spec.field).path(end)
      const oval = sectionPlan(placement, oldLayout, spec.field).path(oldBack)
      now.forEach((point, k) => {
        expect(point[0]).toBeCloseTo(oval[k][0], 6)
        expect(point[1]).toBeCloseTo(oval[k][1], 6)
      })
    }
  })

  it('every row has the same number of points, and the sections still meet', () => {
    for (const placement of [EAST, NORTH, NE]) {
      const plan = sectionPlan(placement, layout, spec.field)
      const count = plan.path(end).length
      for (const d of [0, front, (front + end) / 2, end, end + 10]) expect(plan.path(d)).toHaveLength(count)
    }
  })

  it('the rows are as deep as the tier at the narrowest place (near the corners), and deepest behind the goals', () => {
    expect(narrowestRing(spec)).toBeGreaterThanOrEqual(lower.rows * lower.rowDepth - 1e-6)
    const depth = (placement: SectionPlacement) => {
      const plan = sectionPlan(placement, layout, spec.field)
      const [a, b] = [plan.path(front), plan.path(end)]
      const k = Math.floor(a.length / 2)
      return Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]) / lower.rows
    }
    for (const placement of [EAST, NORTH, NE]) expect(depth(placement)).toBeGreaterThanOrEqual(lower.rowDepth - 1e-6)
    expect(depth(NORTH)).toBeGreaterThan(depth(EAST))
    expect(depth(EAST)).toBeGreaterThan(depth(NE))
  })
})

describe('moving the front and old saves', () => {
  it('the slider rebuilds the ring from the old oval', () => {
    const spec = withFrontRing(ovalWithTrack(), true)
    const moved = withFrontRingSetback(spec, 14)
    expect(moved.layout.frontRing?.setback).toBe(14)
    expect(moved.tiers[0].setback).toBe(14)
    expect(moved.layout.frontRing?.oval).toEqual(spec.layout.frontRing?.oval)
    expect(moved.tiers[0].rows).toBeLessThan(spec.tiers[0].rows)
    expect(withFrontRing(moved, false)).toEqual(ovalWithTrack())
  })

  it('a stadium saved with the ring of phase 35 opens as the remodeled ring', () => {
    const plain = ovalWithTrack()
    // Phase 35 saved: track off, the lower tier raised by lift, no frontRing.oval.
    const old: StadiumSpec = {
      ...plain,
      layout: { ...plain.layout, track: { ...plain.layout.track, enabled: false }, frontRing: { setback: 10, lift: 1.8 } },
      tiers: [{ ...plain.tiers[0], baseHeight: plain.tiers[0].baseHeight + 1.8 }],
    }
    const upgraded = upgradeFrontRing(old)
    expect(upgraded.layout.frontRing?.setback).toBe(10)
    expect(upgraded.layout.frontRing?.oval?.baseHeight).toBeCloseTo(plain.tiers[0].baseHeight)
    expect(upgraded).toEqual(withFrontRing(plain, true, 10))
    const read = specFromJson(specToJson(old))
    expect(read.ok && read.spec).toEqual(upgraded)
    // Already remodeled: unchanged.
    expect(upgradeFrontRing(upgraded)).toBe(upgraded)
  })

  it('stadiums saved before phase 35 (no frontRing) are still valid', () => {
    const spec = ovalWithTrack()
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect('frontRing' in spec.layout).toBe(false)
  })

  it('the checks say what the ring adds', () => {
    const info = checkFeasibility(withFrontRing(olympic(), true)).find((result) => result.id === 'front-ring')
    expect(info?.level).toBe('info')
    expect(info?.message).toContain('remodelado')
    expect(info?.message).toContain('lugares a mais')
    expect(checkFeasibility(olympic()).some((result) => result.id === 'front-ring')).toBe(false)
  })
})
