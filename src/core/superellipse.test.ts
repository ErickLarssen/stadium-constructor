import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { ovalOffset, runoffKeepOut } from './ovalLayout'
import { ALL_PLACEMENTS } from './roofGeometry'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, type SectionPlacement, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import {
  nthRoot,
  exponentFromPercent,
  OVAL_EXPONENT,
  percentFromExponent,
  superellipseAngleAtX,
  superellipseAngleAtZ,
  superellipsePoint,
  superellipseZAtX,
} from './superellipse'
import { createLargeStadiumSpec } from './testStadiums'
import { trackKeepOut } from './track'
import { resolveTiers } from './tierLayout'

const EXPONENTS = [3, 4, 6]
const field = createDefaultSpec().field

function ovalSpec(spec: StadiumSpec, exponent?: number, track = false): StadiumSpec {
  return { ...spec, layout: { ...spec.layout, shape: 'oval', ovalExponent: exponent, track: { ...spec.layout.track, enabled: track } } }
}

/** Value of |x/a|^n + |z/b|^n: 1 on the curve. */
const onCurve = (x: number, z: number, a: number, b: number, n: number) => Math.abs(x / a) ** n + Math.abs(z / b) ** n

describe('superellipse', () => {
  it('n = 2 gives exactly the numbers of the old ellipse code', () => {
    for (const t of [0, 0.3, 1, 2.5, -1.2, Math.PI]) {
      expect(superellipsePoint(60, 50, 2, t)).toEqual([60 * Math.cos(t), 50 * Math.sin(t)])
    }
    expect(superellipseAngleAtX(80, 2, 52.5)).toBe(Math.acos(Math.min(1, 52.5 / 80)))
    expect(superellipseAngleAtZ(60, 2, 34)).toBe(Math.asin(Math.min(1, 34 / 60)))
    expect(superellipseZAtX(80, 60, 2, 52.5)).toBe(60 * Math.sqrt(Math.max(0, 1 - (52.5 / 80) ** 2)))
    expect(nthRoot(2, 2)).toBe(Math.sqrt(2))
  })

  it.each(EXPONENTS)('the points are on the curve (n = %i)', (n) => {
    for (const t of [0, 0.4, Math.PI / 4, 1.3, 2, -2.8]) {
      const [x, z] = superellipsePoint(80, 60, n, t)
      expect(onCurve(x, z, 80, 60, n)).toBeCloseTo(1, 9)
    }
  })

  it.each(EXPONENTS)('the crossings with the cut lines are exact (n = %i)', (n) => {
    expect(superellipsePoint(80, 60, n, superellipseAngleAtX(80, n, 52.5))[0]).toBeCloseTo(52.5, 9)
    expect(superellipsePoint(80, 60, n, superellipseAngleAtZ(60, n, 34))[1]).toBeCloseTo(34, 9)
    const z = superellipseZAtX(80, 60, n, 52.5)
    expect(onCurve(52.5, z, 80, 60, n)).toBeCloseTo(1, 9)
  })

  it('a bigger n makes squarer corners (the curve goes farther out on the diagonal)', () => {
    const diagonal = (n: number) => superellipsePoint(80, 60, n, Math.PI / 4)[0]
    expect(diagonal(4)).toBeGreaterThan(diagonal(2))
    expect(diagonal(6)).toBeGreaterThan(diagonal(4))
  })
})

describe('superellipse oval stadium (phase 25)', () => {
  it('without the exponent, or with 2, the oval is the same as before', () => {
    const before = resolvePlanLayout(ovalSpec(createLargeStadiumSpec()))
    const same = resolvePlanLayout(ovalSpec(createLargeStadiumSpec(), 2))
    expect(same).toEqual(before)
    for (const placement of ALL_PLACEMENTS) {
      expect(sectionPlan(placement, same, field).path(20)).toEqual(sectionPlan(placement, before, field).path(20))
    }
  })

  it.each(EXPONENTS)('the first row goes around the runoff corner and the track (n = %i)', (n) => {
    for (const keepOut of [[runoffKeepOut(field)], [runoffKeepOut(field), ...trackKeepOut()]]) {
      for (const endSpace of [0, 30, 80]) {
        const { x, z } = ovalOffset(field, 8, endSpace, keepOut, n)
        const a = field.length / 2 + 8 + x
        const b = field.width / 2 + 8 + z
        // Inside the ring (or on it): the ring goes around the point.
        for (const [px, pz] of keepOut) expect(onCurve(px, pz, a, b, n)).toBeLessThanOrEqual(1 + 1e-9)
      }
    }
  })

  it.each(EXPONENTS)('seats drawn = capacity, with and without the track (n = %i)', (n) => {
    for (const track of [false, true]) {
      const spec = ovalSpec(createLargeStadiumSpec(), n, track)
      const layout = resolvePlanLayout(spec)
      let drawn = 0
      for (const tier of resolveTiers(spec.tiers)) {
        for (const section of tier.sections) {
          if (!isSectionBuilt(section, layout)) continue
          const seats = sectionSeatMatrices(section.placement, tier, spec.field, layout).length / MATRIX_SIZE
          expect(seats).toBe(sectionCapacity(section, tier, spec.field, layout))
          drawn += seats
        }
      }
      expect(drawn).toBe(computeCapacity(spec))
    }
  })

  it.each(EXPONENTS)('the 8 sections join end to end (n = %i)', (n) => {
    const spec = ovalSpec(createLargeStadiumSpec(), n)
    const layout = resolvePlanLayout(spec)
    const order = ['east', 'ne', 'north', 'nw', 'west', 'sw', 'south', 'se']
    const placements = order.map((name) => ALL_PLACEMENTS.find((p) => (p.kind === 'side' ? p.side : p.corner) === name) as SectionPlacement)
    const ends = placements.map((placement) => {
      const points = sectionPlan(placement, layout, spec.field).path(20)
      const t = sectionTransform(placement, spec.field)
      const world = (p: [number, number]) => applyTransform(t, [p[0], 0, p[1]])
      return { start: world(points[0]), end: world(points[points.length - 1]) }
    })
    ends.forEach((current, i) => {
      const next = ends[(i + 1) % ends.length]
      expect(next.start[0]).toBeCloseTo(current.end[0], 6)
      expect(next.start[2]).toBeCloseTo(current.end[2], 6)
    })
  })

  it.each(EXPONENTS)('a closed end meets the side exactly where the ring crosses the goal line (n = %i)', (n) => {
    const base = ovalSpec(createLargeStadiumSpec(), n)
    const spec = { ...base, layout: { ...base.layout, ends: { north: 'closed' as const, south: 'same' as const } } }
    const layout = resolvePlanLayout(spec)
    const corner = sectionPlan({ kind: 'corner', corner: 'ne' }, layout, spec.field).path(20)
    const side = sectionPlan({ kind: 'side', side: 'east' }, layout, spec.field).path(20)
    const world = (placement: SectionPlacement, p: [number, number]) => applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])
    const sideEnd = world({ kind: 'side', side: 'east' }, side[side.length - 1])
    const cornerStart = world({ kind: 'corner', corner: 'ne' }, corner[0])
    expect(cornerStart[0]).toBeCloseTo(sideEnd[0], 6)
    expect(cornerStart[2]).toBeCloseTo(sideEnd[2], 6)
  })

  it.each([2.5, 3, 4, 5, OVAL_EXPONENT.max])('the drawn curve stays within 5 cm of the real one (n = %s)', (n) => {
    const spec = ovalSpec(createLargeStadiumSpec(), n)
    const layout = resolvePlanLayout(spec)
    for (const placement of ALL_PLACEMENTS) {
      const t = sectionTransform(placement, spec.field)
      for (const d of [8, 60]) {
        const points = sectionPlan(placement, layout, spec.field).path(d)
        const a = spec.field.length / 2 + d + layout.oval.x
        const b = spec.field.width / 2 + d + layout.oval.z
        for (let i = 1; i < points.length; i++) {
          // Middle of each straight piece, in the world, pushed back onto the real curve along its own direction.
          const p = applyTransform(t, [(points[i][0] + points[i - 1][0]) / 2, 0, (points[i][1] + points[i - 1][1]) / 2])
          const scale = onCurve(p[0], p[2], a, b, n) ** (-1 / n)
          expect(Math.hypot(p[0], p[2]) * Math.abs(scale - 1)).toBeLessThan(0.05)
        }
      }
    }
  })
})

describe('"Cantos: do oval ao retângulo" slider (phase 25, step 2)', () => {
  it('0% is the ellipse and 100% the squarest ring', () => {
    expect(exponentFromPercent(0)).toBe(OVAL_EXPONENT.ellipse)
    expect(exponentFromPercent(100)).toBe(OVAL_EXPONENT.max)
    expect(exponentFromPercent(-10)).toBe(OVAL_EXPONENT.ellipse)
    expect(exponentFromPercent(150)).toBe(OVAL_EXPONENT.max)
  })

  it('going to the exponent and back gives the same slider position', () => {
    for (let percent = 0; percent <= 100; percent += 5) {
      expect(Math.round(percentFromExponent(exponentFromPercent(percent)))).toBe(percent)
    }
  })

  it('seats drawn = capacity in the whole range of the slider, with and without the track', () => {
    for (let percent = 0; percent <= 100; percent += 5) {
      for (const track of [false, true]) {
        const spec = ovalSpec(createLargeStadiumSpec(), exponentFromPercent(percent), track)
        const layout = resolvePlanLayout(spec)
        let drawn = 0
        for (const tier of resolveTiers(spec.tiers)) {
          for (const section of tier.sections) {
            if (!isSectionBuilt(section, layout)) continue
            drawn += sectionSeatMatrices(section.placement, tier, spec.field, layout).length / MATRIX_SIZE
          }
        }
        expect(drawn).toBe(computeCapacity(spec))
      }
    }
    // 42 big stadiums: slow on a busy machine (default limit: 5 s).
  }, 30_000)
})
