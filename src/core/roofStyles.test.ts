import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import {
  ARCH_MAX_RISE,
  buildSectionRoofParts,
  MEMBRANE_MAX_SAG,
  roofSpan,
  roofTopHeight,
  roofUnderside,
  ROOF_STYLE_THICKNESS,
} from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, type RoofStyle, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const STYLES: RoofStyle[] = ['flat', 'metal', 'membrane', 'arch']
const spec = createLargeStadiumSpec()
const tiers = resolveTiers(spec.tiers)
const east = { kind: 'side', side: 'east' } as const
const ne = { kind: 'corner', corner: 'ne' } as const
const span = roofSpan(tiers, east, 'full')!

describe('roof styles', () => {
  for (const shape of ['rounded', 'square', 'oval'] as StadiumShape[]) {
    for (const style of STYLES) {
      it(`${shape} / ${style}: faces point outward, the roof stays over the stands`, () => {
        const s = { ...spec, layout: { ...spec.layout, shape } }
        const layout = resolvePlanLayout(s)
        for (const placement of [east, ne]) {
          const pieceSpan = roofSpan(tiers, placement, 'full', layout)!
          const parts = buildSectionRoofParts(placement, pieceSpan, s.field, layout, style)
          expect(allTrianglesFaceTheirNormals(parts.slab)).toBe(true)
          expect(allTrianglesFaceTheirNormals(parts.frame)).toBe(true)
          expect(parts.frame.positions.length > 0).toBe(style === 'membrane')
          const { min, max } = meshBounds(parts.slab)
          // Never lower than the clearance above the stands (membrane: minus its dip), never higher than its top.
          expect(min[1]).toBeGreaterThan(pieceSpan.standTop)
          expect(max[1]).toBeLessThanOrEqual(roofTopHeight(pieceSpan, style) + 1e-6)
        }
      })
    }
  }

  it('the arch rises in the middle, at most 6 m; the others are straight', () => {
    const arch = roofUnderside(span, 'arch')
    const straight = roofUnderside(span, 'flat')
    expect(straight).toHaveLength(2)
    const middle = arch[(arch.length - 1) / 2]
    const lineMiddle = (straight[0][1] + straight[1][1]) / 2
    expect(middle[1]).toBeGreaterThan(lineMiddle)
    expect(middle[1] - lineMiddle).toBeLessThanOrEqual(ARCH_MAX_RISE)
    expect(roofTopHeight(span, 'arch')).toBeGreaterThan(roofTopHeight(span, 'flat'))
  })

  it('the metal sheet is thinner than the concrete slab; the membrane dips between its ribs', () => {
    expect(ROOF_STYLE_THICKNESS.metal).toBeLessThan(ROOF_STYLE_THICKNESS.flat)
    const parts = buildSectionRoofParts(east, span, spec.field, undefined, 'membrane')
    const { min } = meshBounds(parts.slab)
    expect(min[1]).toBeLessThan(span.heightBack)
    expect(span.heightBack - min[1]).toBeLessThanOrEqual(MEMBRANE_MAX_SAG + 1e-6)
  })
})

describe('schema', () => {
  it('accepts every style and the translucent material', () => {
    for (const style of STYLES) {
      const s = createDefaultSpec()
      s.roof = { ...s.roof, style, material: 'translucent' }
      expect(stadiumSpecSchema.safeParse(s).success).toBe(true)
    }
  })
})
