import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import {
  alongEdgeUVs,
  METAL_RIB_PERIOD,
  stadiumRoofSpans,
  ARCH_MAX_RISE,
  buildSectionRoofParts,
  MEMBRANE_MAX_SAG,
  roofSpan,
  roofTopHeight,
  roofUnderside,
  ROOF_STYLE_THICKNESS,
} from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, type PlainRoofStyle, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const STYLES: PlainRoofStyle[] = ['flat', 'metal', 'membrane', 'arch']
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

describe('metal roof ribs (painted)', () => {
  it('u grows along the roof edge, one unit per rib', () => {
    const positions = new Float32Array([-10, 0, 0, 0, 5, 3, 10, 0, 7])
    const uvs = alongEdgeUVs(positions, [[-10, 0], [10, 0]])
    expect(uvs[0]).toBeCloseTo(0)
    expect(uvs[2]).toBeCloseTo(10 / METAL_RIB_PERIOD)
    expect(uvs[4]).toBeCloseTo(20 / METAL_RIB_PERIOD)
  })

  it('follows a bent edge (measured along it)', () => {
    const uvs = alongEdgeUVs(new Float32Array([10, 0, 5, 12, 0, 10, 12, 0, 6]), [[0, 0], [10, 0], [10, 10]])
    expect(uvs[0]).toBeCloseTo(15 / METAL_RIB_PERIOD)
    expect(uvs[2]).toBeCloseTo(20 / METAL_RIB_PERIOD)
    expect(uvs[4]).toBeCloseTo(16 / METAL_RIB_PERIOD)
  })

  it('only the metal roof gets them, one pair per vertex', () => {
    const spec = createLargeStadiumSpec()
    const layout = resolvePlanLayout(spec)
    const [piece] = stadiumRoofSpans(resolveTiers(spec.tiers), { coverage: 'full' }, layout)
    const metal = buildSectionRoofParts(piece.placement, piece.span, spec.field, layout, 'metal')
    expect(metal.slabUVs?.length).toBe((metal.slab.positions.length / 3) * 2)
    expect(buildSectionRoofParts(piece.placement, piece.span, spec.field, layout, 'flat').slabUVs).toBeUndefined()
  })
})
