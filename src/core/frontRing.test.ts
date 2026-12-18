import { describe, expect, it } from 'vitest'
import { buildFrontRing, FRONT_RING_GAP, frontRingRowCount, PITCH_DROP, withFrontRing } from './frontRing'
import { hasTrack } from './ovalLayout'
import { legLength, resolvePlanLayout, type SeatLeg } from './sectionPlan'
import { createDefaultSpec, createTierSections, stadiumSpecSchema, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers } from './tierLayout'

/** An oval stadium with the track on and all 8 sections of the lower tier. */
function ovalWithTrack(): StadiumSpec {
  const spec = createDefaultSpec()
  spec.layout = { ...spec.layout, shape: 'oval', track: { ...spec.layout.track, enabled: true } }
  spec.tiers = [{ ...spec.tiers[0], sections: createTierSections('tier-0', true, true) }]
  return spec
}

/** The same stadium with the new ring on, its first row at `setback`. */
function withRing(setback?: number, base?: number): StadiumSpec {
  const start = ovalWithTrack()
  if (base !== undefined) start.tiers = [{ ...start.tiers[0], baseHeight: base }]
  const spec = withFrontRing(start, true)
  if (setback !== undefined) spec.layout = { ...spec.layout, frontRing: { ...spec.layout.frontRing!, setback } }
  return spec
}

/** Points of a leg at distance `r` from the field line (local frame), every ~0.5 m. */
function legPoints(leg: SeatLeg, r: number): [number, number][] {
  if (leg.kind === 'line') {
    const steps = Math.max(1, Math.ceil(legLength(leg) / 0.5))
    return Array.from({ length: steps + 1 }, (_, k) => [leg.start[0] + ((leg.end[0] - leg.start[0]) * k) / steps, r])
  }
  if (leg.kind === 'arc') {
    const steps = 32
    return Array.from({ length: steps + 1 }, (_, k) => {
      const theta = leg.from + ((leg.to - leg.from) * k) / steps
      return [r * Math.sin(theta), r * Math.cos(theta)]
    })
  }
  return leg.points
}

describe('withFrontRing (turning the new lower ring on and off)', () => {
  it('takes the track away and raises the lower tier by the pitch drop', () => {
    const spec = withRing()
    expect(spec.layout.track.enabled).toBe(false)
    expect(spec.layout.frontRing).toEqual({ setback: 8, lift: PITCH_DROP })
    expect(spec.tiers[0].baseHeight).toBe(2.8)
    expect(hasTrack(spec)).toBe(false)
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
  })

  it('on then off gives back the same stadium', () => {
    const start = ovalWithTrack()
    expect(withFrontRing(withFrontRing(start, true), false)).toEqual(start)
  })

  it('does nothing outside an oval with the track on', () => {
    const rounded = createDefaultSpec()
    expect(withFrontRing(rounded, true)).toBe(rounded)
    const noTrack = ovalWithTrack()
    noTrack.layout = { ...noTrack.layout, track: { ...noTrack.layout.track, enabled: false } }
    expect(withFrontRing(noTrack, true)).toBe(noTrack)
    expect(withFrontRing(noTrack, false)).toBe(noTrack)
  })

  it('raises less when the base height would pass the panel limit, and gives back the same amount', () => {
    const start = ovalWithTrack()
    start.tiers = [{ ...start.tiers[0], baseHeight: 4.3 }]
    const spec = withFrontRing(start, true)
    expect(spec.layout.frontRing?.lift).toBe(0.7)
    expect(spec.tiers[0].baseHeight).toBe(5)
    expect(withFrontRing(spec, false)).toEqual(start)
  })

  it('keeps the old oval where it was with the track', () => {
    const before = resolvePlanLayout(ovalWithTrack())
    const after = resolvePlanLayout(withRing())
    expect(after.oval).toEqual(before.oval)
  })

  it('stadiums saved before phase 35 (no frontRing) are still valid', () => {
    const spec = ovalWithTrack()
    expect('frontRing' in spec.layout).toBe(false)
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
  })
})

describe('frontRingRowCount', () => {
  const tier = createDefaultSpec().tiers[0]
  it('counts the rows whose floor stays below the top', () => {
    // Floors at 1.0, 1.4, 1.8, 2.2, 2.6: the next (3.0) would reach 2.8.
    expect(frontRingRowCount({ ...tier, baseHeight: 1 }, 2.8)).toBe(5)
    expect(frontRingRowCount({ ...tier, baseHeight: 1 }, 1)).toBe(0)
  })
  it('never passes the panel limit of rows', () => {
    expect(frontRingRowCount({ ...tier, baseHeight: 0 }, 100)).toBe(60)
  })
})

describe('buildFrontRing', () => {
  it('is null when the option is off, outside an oval, or with a straight end', () => {
    expect(buildFrontRing(ovalWithTrack())).toBeNull()
    const spec = withRing()
    expect(buildFrontRing({ ...spec, layout: { ...spec.layout, shape: 'rounded' } })).toBeNull()
    expect(buildFrontRing({ ...spec, layout: { ...spec.layout, ends: { north: 'closed', south: 'same' } } })).toBeNull()
  })

  it('starts at the old base height and stays below the first old row', () => {
    const ring = buildFrontRing(withRing())!
    expect(ring.tier.baseHeight).toBe(1)
    expect(ring.oldFront).toBe(2.8)
    expect(ring.tier.rows).toBe(5)
    for (const section of ring.sections) {
      for (const row of section.rows) expect(row.y).toBeLessThan(ring.oldFront)
    }
  })

  it('a higher old stand leaves room for more new rows', () => {
    expect(buildFrontRing(withRing(8, 3.2))!.tier.rows).toBeGreaterThan(buildFrontRing(withRing())!.tier.rows)
  })

  for (const setback of [5, 8, 12, 20]) {
    it(`with the first row at ${setback} m, every row is off the runoff strip and a walkway in front of the old oval`, () => {
      const spec = withRing(setback, 4)
      const ring = buildFrontRing(spec)!
      const layout = resolvePlanLayout(spec)
      const lower = resolveTiers(spec.tiers)[0]
      const a = spec.field.length / 2 + lower.setback + layout.oval.x - FRONT_RING_GAP
      const b = spec.field.width / 2 + lower.setback + layout.oval.z - FRONT_RING_GAP
      const n = layout.exponent
      let checked = 0
      for (const section of ring.sections) {
        const transform = sectionTransform(section.placement, spec.field)
        for (const row of section.rows) {
          expect(row.d - ring.tier.rowDepth / 2).toBeGreaterThanOrEqual(spec.field.runoff - 1e-9)
          for (const leg of row.legs) {
            expect(legLength(leg)).toBeGreaterThanOrEqual(0.5)
            for (const [x, z] of legPoints(leg, row.dBack)) {
              const [wx, , wz] = applyTransform(transform, [x, 0, z])
              expect((Math.abs(wx) / a) ** n + (Math.abs(wz) / b) ** n).toBeLessThanOrEqual(1 + 1e-6)
              checked++
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(0)
    })
  }

  it('rows next to the field run the whole side; farther rows along the touchline get cut by the oval', () => {
    const ring = buildFrontRing(withRing(12, 4))!
    const east = ring.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'east')!
    const north = ring.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'north')!
    expect(legLength(east.rows[0].legs[0])).toBeCloseTo(105)
    // The oval comes closer near the ends of the touchline: the farther rows there are shorter.
    expect(legLength(east.rows[east.rows.length - 1].legs[0])).toBeLessThan(100)
    // Behind the goals the oval is far: every row runs the whole goal line.
    for (const row of north.rows) expect(legLength(row.legs[0])).toBeCloseTo(68)
  })

  it('only builds where the lower tier has a section', () => {
    const spec = withRing()
    spec.tiers = [{ ...spec.tiers[0], sections: createTierSections('tier-0', true, false) }]
    const ring = buildFrontRing(spec)!
    expect(ring.sections.every((s) => s.placement.kind === 'side')).toBe(true)
    expect(ring.sections).toHaveLength(4)
  })
})

describe('capacity and checks of the new ring (step 2)', () => {
  it('the stadium gains exactly the places of the new ring', async () => {
    const { computePlaces, frontRingPlaces } = await import('./capacity')
    const start = ovalWithTrack()
    const spec = withFrontRing(start, true)
    const ring = buildFrontRing(spec)!
    const added = frontRingPlaces(ring)
    expect(added.seats).toBeGreaterThan(3000)
    // The old tier keeps its seats (it only went up), so the total is the old one plus the new ring.
    expect(computePlaces(spec).seats).toBe(computePlaces(start).seats + added.seats)
  })

  it('a VIP section stays VIP in front (wider seats: fewer of them)', async () => {
    const { frontRingPlaces } = await import('./capacity')
    const spec = withRing()
    const vip = { ...spec, tiers: [{ ...spec.tiers[0], sections: spec.tiers[0].sections.map((s) => ({ ...s, seating: 'vip' as const })) }] }
    expect(frontRingPlaces(buildFrontRing(vip)!).seats).toBeLessThan(frontRingPlaces(buildFrontRing(spec)!).seats)
  })

  it('reports the new rows and checks the view of the first old rows over them', async () => {
    const { checkFrontRing, checkFeasibility } = await import('./feasibility')
    const spec = withRing()
    const results = checkFrontRing(spec)
    expect(results.find((r) => r.id === 'front-ring')?.message).toMatch(/5 fileiras novas/)
    // 2,8 m high, 30 m behind the goal line: the new rows in front hide the edge of the field.
    const sight = results.find((r) => r.id === 'front-ring-old-sight')
    expect(sight?.level).toBe('warning')
    expect(sight?.norm).toBe(true)
    expect(checkFeasibility(spec).some((r) => r.id === 'front-ring-old-sight')).toBe(true)
    expect(checkFrontRing(ovalWithTrack())).toEqual([])
  })

  it('the old rows see over the new ring when they start high enough', async () => {
    const { oldFrontSight } = await import('./frontRing')
    const spec = withRing()
    const ring = buildFrontRing(spec)!
    const needed = Math.max(...oldFrontSight(spec, ring, 60).map((s) => s.neededBase))
    // Same new ring, old tier raised to the height the check asks for: no section is blind any more.
    const raised = { ...ring, oldFront: needed + 0.01 }
    for (const sight of oldFrontSight(spec, raised, 60)) expect(sight.cValue).toBeGreaterThanOrEqual(60 - 1e-6)
  })
})
