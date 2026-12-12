import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { pointAtFraction } from './meshBuilder'
import { BACK_WALL_THICKNESS, roofSpan, roofTopHeight, roofUnderside } from './roofGeometry'
import { buildRoofStructure, MAST_ABOVE, MAST_OFFSET, TRUSS_SPACING } from './roofStructure'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, type PlainRoofStyle, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const STYLES: PlainRoofStyle[] = ['flat', 'metal', 'membrane', 'arch']
const spec = createLargeStadiumSpec()
const tiers = resolveTiers(spec.tiers)
const placements = [
  { kind: 'side', side: 'east' },
  { kind: 'corner', corner: 'ne' },
] as const

/** A point of the unit frame moved by copy `i` (column-major 4x4 matrix). */
function place(m: Float32Array, i: number, p: [number, number, number]): [number, number, number] {
  const o = i * 16
  return [
    m[o] * p[0] + m[o + 4] * p[1] + m[o + 8] * p[2] + m[o + 12],
    m[o + 1] * p[0] + m[o + 5] * p[1] + m[o + 9] * p[2] + m[o + 13],
    m[o + 2] * p[0] + m[o + 6] * p[1] + m[o + 10] * p[2] + m[o + 14],
  ]
}

describe('roof structure', () => {
  for (const shape of ['rounded', 'square', 'oval'] as StadiumShape[]) {
    it(`${shape}: trusses sit under the roof, above the stands, from the front edge to the back wall`, () => {
      const layout = resolvePlanLayout({ ...spec, layout: { ...spec.layout, shape } })
      for (const placement of placements) {
        const span = roofSpan(tiers, placement, 'full', layout)!
        const path = sectionPlan(placement, layout, spec.field).path
        for (const style of STYLES) {
          const { unit, matrices } = buildRoofStructure('truss', span, path, style)
          expect(allTrianglesFaceTheirNormals(unit)).toBe(true)
          const { min, max } = meshBounds(unit)
          expect(min[1]).toBeGreaterThan(span.standTop + 1)
          const line = roofUnderside(span, style)
          expect(max[1]).toBeLessThanOrEqual(Math.max(...line.map((p) => p[1])) + 1e-6)
          // One truss every 8 m (both ends included).
          const count = matrices.length / 16
          expect(count).toBeGreaterThanOrEqual(2)
          // The back end of each truss reaches the back wall at the same place along the path.
          const back = span.dBack + BACK_WALL_THICKNESS
          for (const i of [0, Math.floor(count / 2), count - 1]) {
            const f = i / (count - 1)
            const expected = pointAtFraction(path(back), f).point
            const got = place(matrices, i, [back - span.dFront, 0, 0])
            expect(Math.hypot(got[0] - expected[0], got[2] - expected[1])).toBeLessThan(0.3)
          }
        }
      }
    })
  }

  it('the trusses are about 8 m apart', () => {
    const span = roofSpan(tiers, placements[0], 'full')!
    const path = sectionPlan(placements[0], resolvePlanLayout(spec), spec.field).path
    const { matrices } = buildRoofStructure('truss', span, path, 'flat')
    const gap = Math.hypot(matrices[16 + 12] - matrices[12], matrices[16 + 14] - matrices[14])
    expect(gap).toBeGreaterThan(TRUSS_SPACING * 0.75)
    expect(gap).toBeLessThan(TRUSS_SPACING * 1.25)
  })

  it('masts stand behind the back wall and rise above the roof', () => {
    for (const style of STYLES) {
      const span = roofSpan(tiers, placements[0], 'full')!
      const path = sectionPlan(placements[0], resolvePlanLayout(spec), spec.field).path
      const { unit, matrices } = buildRoofStructure('masts', span, path, style)
      expect(allTrianglesFaceTheirNormals(unit)).toBe(true)
      expect(meshBounds(unit).max[1]).toBeCloseTo(roofTopHeight(span, style) + MAST_ABOVE)
      expect(meshBounds(unit).min[1]).toBeCloseTo(0, 1)
      expect(matrices.length / 16).toBeGreaterThanOrEqual(1)
      // East side: outward is +x in the local frame... the mast base is MAST_OFFSET behind the back wall.
      const base = place(matrices, 0, [MAST_OFFSET, 0, 0])
      const wall = place(matrices, 0, [0, 0, 0])
      expect(Math.hypot(base[0] - wall[0], base[2] - wall[2])).toBeCloseTo(MAST_OFFSET)
    }
  })
})

describe('schema', () => {
  it('accepts the structure, optional', () => {
    for (const structure of ['truss', 'masts'] as const) {
      const s = createDefaultSpec()
      s.roof = { ...s.roof, structure }
      expect(stadiumSpecSchema.safeParse(s).success).toBe(true)
    }
    const s = createDefaultSpec()
    s.roof = { ...s.roof, structure: 'cables' as never }
    expect(stadiumSpecSchema.safeParse(s).success).toBe(false)
  })
})
