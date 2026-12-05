import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { minOvalEndSpace, OVAL_MAX_SIDE_EXTRA, ovalOffset, runoffKeepOut } from './ovalLayout'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { applyTransform, buildSectionGeometry, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import { ALL_PLACEMENTS } from './roofGeometry'

const field = createDefaultSpec().field // 105 x 68, runoff 5

function oval(spec: StadiumSpec, ovalEndSpace = spec.layout.ovalEndSpace): StadiumSpec {
  return { ...spec, layout: { ...spec.layout, shape: 'oval', ovalEndSpace } }
}

describe('ovalOffset', () => {
  it('default oval: 38 m behind the goals, about 18 m along the touchlines', () => {
    const offset = ovalOffset(field, 8, 30)
    expect(8 + offset.x).toBe(38)
    expect(8 + offset.z).toBeCloseTo(18.4, 1)
  })

  it('more space behind the goals lets the sides come closer', () => {
    expect(ovalOffset(field, 8, 60).z).toBeLessThan(ovalOffset(field, 8, 30).z)
  })

  it('the first-row ellipse goes around the corner of the runoff strip', () => {
    for (const endSpace of [0, 13, 30, 80]) {
      const { x, z } = ovalOffset(field, 8, endSpace)
      const [px, pz] = runoffKeepOut(field)
      const a = field.length / 2 + 8 + x
      const b = field.width / 2 + 8 + z
      expect((px / a) ** 2 + (pz / b) ** 2).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it('a too small end space is raised to the automatic minimum (sides never more than 25 m extra)', () => {
    const min = minOvalEndSpace(field, 8, [runoffKeepOut(field)])
    expect(min).toBe(13)
    const offset = ovalOffset(field, 8, 0)
    expect(offset.x).toBe(min)
    expect(offset.z).toBeLessThanOrEqual(OVAL_MAX_SIDE_EXTRA)
  })
})

describe('oval stadium', () => {
  const big = oval(createLargeStadiumSpec())
  const layout = resolvePlanLayout(big)

  it('seats drawn = capacity, in every section of every tier', () => {
    let drawn = 0
    for (const tier of resolveTiers(big.tiers)) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, 'oval')) continue
        const seats = sectionSeatMatrices(section.placement, tier, big.field, layout).length / MATRIX_SIZE
        expect(seats).toBe(sectionCapacity(section, tier, big.field, layout))
        drawn += seats
      }
    }
    expect(drawn).toBe(computeCapacity(big))
    expect(drawn).toBeGreaterThan(60000)
  })

  it('the 8 sections join end to end: each one starts where the previous one ends', () => {
    // Order around the ellipse (the way the paths run).
    const order = ['east', 'ne', 'north', 'nw', 'west', 'sw', 'south', 'se']
    const placements = order.map((name) => ALL_PLACEMENTS.find((p) => (p.kind === 'side' ? p.side : p.corner) === name)!)
    const ends = placements.map((placement) => {
      const points = sectionPlan(placement, layout, big.field).path(20)
      const t = sectionTransform(placement, big.field)
      const world = (p: [number, number]) => applyTransform(t, [p[0], 0, p[1]])
      return { start: world(points[0]), end: world(points[points.length - 1]) }
    })
    ends.forEach((current, i) => {
      const next = ends[(i + 1) % ends.length]
      expect(next.start[0]).toBeCloseTo(current.end[0], 6)
      expect(next.start[2]).toBeCloseTo(current.end[2], 6)
    })
  })

  it('no seat is inside the runoff strip, and every face of the stands points outward', () => {
    const tier = resolveTiers(big.tiers)[0]
    const [px, pz] = runoffKeepOut(big.field)
    for (const placement of ALL_PLACEMENTS) {
      const matrices = sectionSeatMatrices(placement, tier, big.field, layout)
      const t = sectionTransform(placement, big.field)
      for (let i = 0; i < matrices.length / MATRIX_SIZE; i += 7) {
        const [x, , z] = applyTransform(t, seatPosition(matrices, i))
        expect(Math.abs(x) > px || Math.abs(z) > pz).toBe(true)
      }
      expect(allTrianglesFaceTheirNormals(buildSectionGeometry(placement, tier, big.field, layout))).toBe(true)
    }
  })

  it('behind the goals (middle of the north section), the first row is at the chosen distance', () => {
    const tier = resolveTiers(big.tiers)[0]
    const points = sectionPlan({ kind: 'side', side: 'north' }, layout, big.field).path(tier.setback)
    // North local frame: z = distance out from the goal line. The middle point is on the long axis.
    const middle = points[(points.length - 1) / 2]
    expect(middle[0]).toBeCloseTo(0, 6)
    expect(middle[1]).toBeCloseTo(tier.setback + layout.oval.x, 6)
    // The section curves toward the field at its ends (it is a piece of ellipse).
    const north = buildSectionGeometry({ kind: 'side', side: 'north' }, tier, big.field, layout)
    expect(meshBounds(north).min[2]).toBeLessThan(tier.setback + layout.oval.x)
  })
})
