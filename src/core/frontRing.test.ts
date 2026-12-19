import { describe, expect, it } from 'vitest'
import { instanceCount, sectionAisleStairs } from './aisleStairs'
import { computeCapacity, computePlaces } from './capacity'
import { checkFeasibility } from './feasibility'
import { hasFrontRing, narrowestRing, PITCH_DROP, RING_MIN_C_VALUE, ringAreaCValues, upgradeFrontRing, withFrontRing, withFrontRingSetback } from './frontRing'
import { hasTrack } from './ovalLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { sectionSeatMatrices } from './seatLayout'
import { createDefaultSpec, createTierSections, type SectionPlacement, stadiumSpecSchema, type StadiumSpec } from './spec'
import { STADIUM_TEMPLATES } from './templates'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierAt, tierBackEdge, tierTopHeight } from './tierLayout'
import { buildSectionTunnelParts, isTunnelSection } from './tunnelGeometry'
import { sectionVomitoryCut } from './vomitoryGeometry'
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
    expect(spec.layout.frontRing?.lift).toBe(PITCH_DROP)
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

  it('is ONE ring: more rows in the lower tier, the top where it was (plus the lowered pitch), the upper tier on it', () => {
    const start = olympic()
    const spec = withFrontRing(start, true)
    expect(spec.tiers).toHaveLength(start.tiers.length)
    const [oldLower, oldUpper] = resolveTiers(start.tiers)
    const [lower, upper] = resolveTiers(spec.tiers)
    expect(lower.rows).toBeGreaterThan(oldLower.rows)
    const lift = spec.layout.frontRing!.lift
    expect(tierTopHeight(lower)).toBeCloseTo(tierTopHeight(oldLower) + lift, 3)
    expect(upper.baseHeight).toBeCloseTo(oldUpper.baseHeight + lift, 3)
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
  const side = spec.layout.frontRing!.sideSetback!
  const end = tierBackEdge(lower)
  const oval = spec.layout.frontRing!.oval!

  it('the first row follows the field: straight along the sides and the ends (each at its distance), a quarter ellipse at the corners', () => {
    expect(side).toBeLessThanOrEqual(front)
    for (const [, z] of sectionPlan(EAST, layout, spec.field).path(front)) expect(z).toBeCloseTo(side, 6)
    for (const [, z] of sectionPlan(NORTH, layout, spec.field).path(front)) expect(z).toBeCloseTo(front, 6)
    // The corner, in world coordinates: on the ellipse with radii (front, side) around the field corner.
    const transform = sectionTransform(NE, spec.field)
    for (const [x, z] of sectionPlan(NE, layout, spec.field).path(front)) {
      const [wx, , wz] = applyTransform(transform, [x, 0, z])
      const u = (wx - spec.field.length / 2) / front
      const v = (wz - spec.field.width / 2) / side
      expect(Math.hypot(u, v)).toBeGreaterThan(0.99)
      expect(Math.hypot(u, v)).toBeLessThan(1.0001)
    }
  })

  it('the last row is the old oval, where the old lower tier ended', () => {
    const oldLayout = resolvePlanLayout(olympic())
    const oldBack = oval.setback + oval.rows * oval.rowDepth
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
    expect(narrowestRing(spec)).toBeGreaterThanOrEqual(lower.rows * oval.rowDepth - 1e-6)
    const depth = (placement: SectionPlacement) => {
      const plan = sectionPlan(placement, layout, spec.field)
      const [a, b] = [plan.path(front), plan.path(end)]
      const k = Math.floor(a.length / 2)
      return Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]) / lower.rows
    }
    for (const placement of [EAST, NORTH, NE]) expect(depth(placement)).toBeGreaterThanOrEqual(oval.rowDepth - 1e-6)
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

describe('seats, stairs, tunnel and vomitories on the remodeled ring (phase 42, step 2)', () => {
  /** Every seat of the stadium in world coordinates, and the aisle steps of each lower section. */
  function drawn(spec: StadiumSpec) {
    const layout = resolvePlanLayout(spec)
    const seats: [number, number, number][] = []
    const stairs: Record<string, number> = {}
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const own = tierAt(tier, section.placement)
        const matrices = sectionSeatMatrices(section.placement, own, spec.field, layout, section)
        const transform = sectionTransform(section.placement, spec.field)
        for (let i = 0; i < matrices.length; i += 16) seats.push(applyTransform(transform, [matrices[i + 12], matrices[i + 13], matrices[i + 14]]))
        if (tier.level === 0) stairs[section.id] = instanceCount(sectionAisleStairs(section.placement, own, spec.field, layout, section).steps)
      }
    }
    return { seats, stairs }
  }

  /** Pairs of seats closer than a seat width at the same height (seats drawn into each other). */
  function overlapping(seats: readonly [number, number, number][]): number {
    const grid = new Map<string, number[]>()
    seats.forEach(([x, , z], i) => {
      const key = `${Math.floor(x)},${Math.floor(z)}`
      grid.set(key, [...(grid.get(key) ?? []), i])
    })
    let count = 0
    seats.forEach(([x, y, z], i) => {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const j of grid.get(`${Math.floor(x) + dx},${Math.floor(z) + dz}`) ?? []) {
            const [ox, oy, oz] = seats[j]
            if (j > i && Math.hypot(x - ox, z - oz) < 0.42 && Math.abs(y - oy) < 0.3) count++
          }
        }
      }
    })
    return count
  }

  const withExtras = (position: 'side' | 'corner'): StadiumSpec => {
    const spec = ovalWithTrack()
    return { ...spec, tiers: [{ ...spec.tiers[0], tunnel: { kind: 'retractable', position }, vomitories: true, broadcast: { booths: 8 } }] }
  }

  for (const [name, start] of [
    ['Olympic', olympic()],
    ['tunnel on the side, vomitories and TV booths', withExtras('side')],
    ['tunnel in the corner', withExtras('corner')],
  ] as const) {
    it(`${name}: the seats drawn are the seats counted, none overlap, every section has stairs`, () => {
      const spec = withFrontRing(start, true)
      const { seats, stairs } = drawn(spec)
      expect(seats.length).toBe(computePlaces(spec).seats)
      expect(seats.every((point) => point.every(Number.isFinite))).toBe(true)
      expect(overlapping(seats)).toBe(0)
      for (const count of Object.values(stairs)) expect(count).toBeGreaterThan(0)
    })
  }

  it('the tunnel and the vomitories still cut the remodeled tier', () => {
    const spec = withFrontRing(withExtras('side'), true)
    const layout = resolvePlanLayout(spec)
    const [lower] = resolveTiers(spec.tiers)
    const west = lower.sections.find((section) => section.id === 'tier-0-west')!
    expect(isTunnelSection(lower, west.placement)).toBe(true)
    expect(buildSectionTunnelParts(west.placement, lower, spec.field, layout).concrete.positions.length).toBeGreaterThan(0)
    for (const section of lower.sections) expect(sectionVomitoryCut(section.placement, lower, spec.field, layout, section)).toBeDefined()
  })
})

describe('everyone sees the field (phase 42, step 3)', () => {
  const cauldron = (): StadiumSpec => {
    const spec = STADIUM_TEMPLATES.find((template) => template.id === 'oval-cauldron')!.create()
    return { ...spec, layout: { ...spec.layout, track: { ...spec.layout.track, enabled: true } } }
  }

  for (const [name, start] of [
    ['default oval', ovalWithTrack()],
    ['Olympic', olympic()],
    ['Caldeirão', cauldron()],
  ] as const) {
    it(`${name}: every row reaches the C value along the touchlines, behind the goals and in the corners`, () => {
      const spec = withFrontRing(start, true)
      const areas = ringAreaCValues(spec)!
      for (const values of Object.values(areas)) expect(Math.min(...values)).toBeGreaterThanOrEqual(RING_MIN_C_VALUE - 1e-6)
      expect(spec.tiers[0].rake).toBe('cvalue')
      expect(spec.layout.frontRing!.sideSetback!).toBeLessThanOrEqual(spec.tiers[0].setback)
      expect(computeCapacity(spec)).toBeGreaterThan(computeCapacity(start))
      const ids = checkFeasibility(spec).map((result) => result.id)
      expect(ids).not.toContain('front-ring-c-value')
      expect(ids).not.toContain('front-ring-slope')
    })
  }

  it('the nearest distance of the panel keeps every front at least that far', () => {
    const spec = withFrontRingSetback(withFrontRing(olympic(), true), 15)
    expect(spec.layout.frontRing?.setback).toBe(15)
    expect(spec.layout.frontRing!.sideSetback!).toBeGreaterThanOrEqual(15)
    expect(spec.tiers[0].setback).toBeGreaterThanOrEqual(15)
  })

  it('cannot be built while a side of the lower tier has its own measures', () => {
    const start = ovalWithTrack()
    const own: StadiumSpec = {
      ...start,
      tiers: [{ ...start.tiers[0], sections: start.tiers[0].sections.map((s) => (s.id === 'tier-0-east' ? { ...s, override: { rows: 20 } } : s)) }],
    }
    expect(withFrontRing(own, true)).toBe(own)
  })
})
