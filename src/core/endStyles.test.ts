import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { ALL_PLACEMENTS } from './roofGeometry'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isCornerAvailable, isSectionBuilt, placementEnd, resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { EndStyle, StadiumShape, StadiumSpec } from './spec'
import { applyTransform, buildSectionGeometry, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import { TRACK_OUTER_RADIUS, TRACK_STRAIGHT } from './track'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'rectangular', 'oval']
const STYLES: EndStyle[] = ['same', 'closed', 'open']

function stadium(shape: StadiumShape, north: EndStyle, south: EndStyle = 'same', track = false): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape, ends: { north, south }, track: { ...spec.layout.track, enabled: track } }
  return spec
}

/** World points of a section's path at distance d, start and end. */
function ends(spec: StadiumSpec, name: string, d: number) {
  const layout = resolvePlanLayout(spec)
  const placement = ALL_PLACEMENTS.find((p) => (p.kind === 'side' ? p.side : p.corner) === name)!
  const points = sectionPlan(placement, layout, spec.field).path(d)
  const t = sectionTransform(placement, spec.field)
  const world = (p: [number, number]) => applyTransform(t, [p[0], 0, p[1]])
  return { start: world(points[0]), end: world(points[points.length - 1]) }
}

describe('end styles', () => {
  it('knows which end each section belongs to', () => {
    expect(placementEnd({ kind: 'side', side: 'east' })).toBeNull()
    expect(placementEnd({ kind: 'corner', corner: 'nw' })).toBe('north')
    expect(placementEnd({ kind: 'corner', corner: 'se' })).toBe('south')
  })

  for (const shape of SHAPES) {
    for (const style of STYLES) {
      it(`${shape} with a "${style}" north end: seats drawn = capacity, faces point outward`, () => {
        const spec = stadium(shape, style)
        const layout = resolvePlanLayout(spec)
        let drawn = 0
        for (const tier of resolveTiers(spec.tiers)) {
          for (const section of tier.sections) {
            if (!isSectionBuilt(section, layout)) continue
            const seats = sectionSeatMatrices(section.placement, tier, spec.field, layout).length / MATRIX_SIZE
            expect(seats).toBe(sectionCapacity(section, tier, spec.field, layout))
            drawn += seats
            if (tier.level === 0) {
              expect(allTrianglesFaceTheirNormals(buildSectionGeometry(section.placement, tier, spec.field, layout))).toBe(true)
            }
          }
        }
        expect(drawn).toBe(computeCapacity(spec))
      })
    }
  }

  it('an open end leaves its two corners unbuilt (the other end keeps them)', () => {
    const layout = resolvePlanLayout(stadium('rounded', 'open'))
    expect(isCornerAvailable({ kind: 'corner', corner: 'ne' }, layout)).toBe(false)
    expect(isCornerAvailable({ kind: 'corner', corner: 'nw' }, layout)).toBe(false)
    expect(isCornerAvailable({ kind: 'corner', corner: 'se' }, layout)).toBe(true)
  })

  it('a closed end brings corners back even in a rectangular stadium', () => {
    const layout = resolvePlanLayout(stadium('rectangular', 'closed'))
    expect(isCornerAvailable({ kind: 'corner', corner: 'ne' }, layout)).toBe(true)
    expect(isCornerAvailable({ kind: 'corner', corner: 'sw' }, layout)).toBe(false)
  })

  it('oval with a straight closed end: side, corner and end join exactly (a horseshoe with a straight end)', () => {
    const spec = stadium('oval', 'closed', 'closed')
    for (const [a, b] of [
      ['east', 'ne'],
      ['ne', 'north'],
      ['north', 'nw'],
      ['nw', 'west'],
      ['west', 'sw'],
      ['sw', 'south'],
      ['south', 'se'],
      ['se', 'east'],
    ]) {
      const end = ends(spec, a, 20).end
      const start = ends(spec, b, 20).start
      expect(start[0]).toBeCloseTo(end[0], 6)
      expect(start[2]).toBeCloseTo(end[2], 6)
    }
  })

  it('oval with track: a straight end stays outside the track bend', () => {
    const spec = stadium('oval', 'closed', 'same', true)
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    const matrices = sectionSeatMatrices({ kind: 'side', side: 'north' }, tier, spec.field, layout)
    const t = sectionTransform({ kind: 'side', side: 'north' }, spec.field)
    for (let i = 0; i < matrices.length / MATRIX_SIZE; i += 9) {
      const [x] = applyTransform(t, seatPosition(matrices, i))
      expect(x).toBeGreaterThan(TRACK_STRAIGHT / 2 + TRACK_OUTER_RADIUS)
    }
  })

  it('oval without track: a straight end comes close to the field, like a normal stand', () => {
    const spec = stadium('oval', 'closed')
    expect(ends(spec, 'north', 8).start[0]).toBeCloseTo(spec.field.length / 2 + 8)
  })
})
