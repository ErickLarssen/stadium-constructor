import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity, tierCapacity } from './capacity'
import { meshBounds, allTrianglesFaceTheirNormals } from './meshTestUtils'
import { buildSectionRoofGeometry, roofSpan } from './roofGeometry'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, legLength, sectionPlan, shapeLayout, SQUARE_CORNER_GAP } from './sectionPlan'
import { createDefaultSpec, type StadiumShape, type StadiumSpec } from './spec'
import { buildSectionGeometry, mergeStandParts, buildSectionStandParts } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'rectangular']
const field = createDefaultSpec().field
const corner = { kind: 'corner' as const, corner: 'ne' as const }
const lower = createDefaultSpec().tiers[0] // first row 8 m out, 25 rows of 0.8 m

function withShape(spec: StadiumSpec, shape: StadiumShape): StadiumSpec {
  return { ...spec, layout: { ...spec.layout, shape } }
}

describe('sectionPlan', () => {
  it('sides are the same straight line in every shape', () => {
    for (const shape of SHAPES) {
      const legs = sectionPlan({ kind: 'side', side: 'east' }, shapeLayout(shape), field).seatLegs(10)
      expect(legs).toHaveLength(1)
      expect(legLength(legs[0])).toBeCloseTo(105)
    }
  })

  it('rounded corner: one 90° arc', () => {
    const [leg] = sectionPlan(corner, shapeLayout('rounded'), field).seatLegs(10)
    expect(legLength(leg)).toBeCloseTo((10 * Math.PI) / 2)
  })

  it('square corner: an L of two legs, each leaving a seat-wide gap at the corner point', () => {
    const legs = sectionPlan(corner, shapeLayout('square'), field).seatLegs(10)
    expect(legs).toHaveLength(2)
    for (const leg of legs) expect(legLength(leg)).toBeCloseTo(10 - SQUARE_CORNER_GAP)
    expect(sectionPlan(corner, shapeLayout('square'), field).path(10)).toEqual([
      [0, 10],
      [10, 10],
      [10, 0],
    ])
  })

  it('rectangular stadiums never build corners (but keep the choice)', () => {
    const on = { enabled: true, placement: corner }
    expect(isSectionBuilt(on, 'rectangular')).toBe(false)
    expect(isSectionBuilt(on, 'square')).toBe(true)
    expect(isSectionBuilt({ enabled: true, placement: { kind: 'side', side: 'east' } }, 'rectangular')).toBe(true)
  })
})

describe('every shape: seats drawn = capacity', () => {
  for (const shape of SHAPES) {
    it(`${shape}: big 3-tier stadium`, () => {
      const spec = withShape(createLargeStadiumSpec(), shape)
      let drawn = 0
      for (const tier of resolveTiers(spec.tiers)) {
        for (const section of tier.sections) {
          if (!isSectionBuilt(section, shape)) continue
          const seats = sectionSeatMatrices(section.placement, tier, spec.field, shapeLayout(shape)).length / MATRIX_SIZE
          expect(seats).toBe(sectionCapacity(section, tier, spec.field, shapeLayout(shape)))
          drawn += seats
        }
      }
      expect(drawn).toBe(computeCapacity(spec))
    })
  }

  it('the rounded shape: 65,324 seats (67,024 before the straight corner aisles of phase 14)', () => {
    expect(computeCapacity(createLargeStadiumSpec())).toBe(65324)
  })

  it('square corners hold more seats than rounded ones; rectangular has none in the corners', () => {
    const big = createLargeStadiumSpec()
    const caps = Object.fromEntries(SHAPES.map((shape) => [shape, computeCapacity(withShape(big, shape))]))
    expect(caps.square).toBeGreaterThan(caps.rounded)
    expect(caps.rectangular).toBeLessThan(caps.rounded)
    const tier = resolveTiers(big.tiers)[0]
    const sidesOnly = tier.sections.filter((s) => s.placement.kind === 'side')
    expect(tierCapacity(tier, big.field, shapeLayout('rectangular'))).toBe(
      sidesOnly.reduce((sum, s) => sum + sectionCapacity(s, tier, big.field, shapeLayout('rounded')), 0),
    )
  })
})

describe('square corner geometry', () => {
  it('seats stay inside the L, face the field and never overlap at the corner point', () => {
    const matrices = sectionSeatMatrices(corner, lower, field, shapeLayout('square'))
    const count = matrices.length / MATRIX_SIZE
    const positions = Array.from({ length: count }, (_, i) => seatPosition(matrices, i))
    for (const [x, , z] of positions) {
      expect(Math.max(x, z)).toBeGreaterThan(8 - 1e-6) // on the L, never inside the square
      expect(Math.min(x, z)).toBeGreaterThan(-1e-6)
    }
    // Any two seats of the same row are at least a seat apart.
    const row0 = positions.filter(([, y]) => Math.abs(y - lower.baseHeight) < 1e-6)
    for (let i = 0; i < row0.length; i++) {
      for (let j = i + 1; j < row0.length; j++) {
        expect(Math.hypot(row0[i][0] - row0[j][0], row0[i][2] - row0[j][2])).toBeGreaterThan(0.49)
      }
    }
  })

  it('the stand fills the L up to the corner point, and every face points outward', () => {
    const mesh = buildSectionGeometry(corner, lower, field, shapeLayout('square'))
    const { max } = meshBounds(mesh)
    expect(max[0]).toBeCloseTo(28)
    expect(max[2]).toBeCloseTo(28)
    expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
    expect(allTrianglesFaceTheirNormals(mergeStandParts(buildSectionStandParts(corner, lower, field, shapeLayout('square'))))).toBe(true)
  })

  it('the roof follows the square corner', () => {
    const spec = withShape(createDefaultSpec(), 'square')
    spec.tiers[0].sections = spec.tiers[0].sections.map((s) => ({ ...s, enabled: true }))
    const span = roofSpan(resolveTiers(spec.tiers), corner, 'full', 'square')
    expect(span).not.toBeNull()
    const roof = buildSectionRoofGeometry(corner, span!, spec.field, shapeLayout('square'))
    const { max } = meshBounds(roof)
    expect(max[0]).toBeGreaterThan(28)
    expect(max[2]).toBeGreaterThan(28)
    expect(roofSpan(resolveTiers(spec.tiers), corner, 'full', 'rectangular')).toBeNull()
  })
})
