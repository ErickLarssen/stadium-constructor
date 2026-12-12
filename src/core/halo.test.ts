import { describe, expect, it } from 'vitest'
import { roofLook } from './catalog/roofs'
import { buildHalo, HALO_DEPTH, HALO_HEIGHTS, HALO_INSET, HALO_TILT, haloBlocker, haloOutline, outlinePath, TRUSS_GAP } from './halo'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { roofUnderside, stadiumRoofSpans } from './roofGeometry'
import { HEADROOM } from './screens'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

function withHalo(shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.roof = { ...spec.roof, coverage: 'full' }
  delete spec.roof.sectionCoverage
  spec.screens = { positions: ['halo'], size: 'medium', content: 'rotate' }
  return spec
}

describe('validation', () => {
  it('accepted with a full roof everywhere', () => {
    expect(stadiumSpecSchema.safeParse(withHalo()).success).toBe(true)
  })

  it('refused without a full roof on every side and corner, with a message in Portuguese', () => {
    const partial = withHalo()
    partial.roof = { ...partial.roof, coverage: 'partial' }
    const result = stadiumSpecSchema.safeParse(partial)
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.message)).toContain('O halo 360° precisa de cobertura total em todos os lados e cantos.')
    const oneCorner = withHalo()
    oneCorner.roof = { ...oneCorner.roof, sectionCoverage: { ne: 'partial' } }
    expect(stadiumSpecSchema.safeParse(oneCorner).success).toBe(false)
    expect(haloBlocker(oneCorner)).toBe('roof')
    // Sections listed with "full" are fine.
    const listed = withHalo()
    listed.roof = { ...listed.roof, sectionCoverage: { ne: 'full' } }
    expect(stadiumSpecSchema.safeParse(listed).success).toBe(true)
  })

  it('never together with the LED ring', () => {
    const both = withHalo()
    both.screens = { positions: ['halo', 'ring'], size: 'medium', content: 'rotate' }
    expect(stadiumSpecSchema.safeParse(both).success).toBe(false)
  })

  it('needs stands with a roof on all four sides', () => {
    const spec = withHalo()
    spec.tiers = spec.tiers.map((tier) => ({
      ...tier,
      sections: tier.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'south' ? { ...s, enabled: false } : s)),
    }))
    expect(haloBlocker(spec)).toBe('stands')
    expect(buildHalo(spec)).toBeNull()
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}: outline`, () => {
    const spec = withHalo(shape)
    const outline = haloOutline(spec)!
    const layout = resolvePlanLayout(spec)
    const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
    const front = (side: string) => spans.find((s) => s.placement.kind === 'side' && s.placement.side === side)!.span

    it('a rounded rectangle just behind the front edge of the roof, corners centered on the field corners when even', () => {
      expect(outline).not.toBeNull()
      const a = Math.min(front('north').dFront, front('south').dFront) + HALO_INSET
      const b = Math.min(front('east').dFront, front('west').dFront) + HALO_INSET
      expect(outline.halfX).toBeCloseTo(spec.field.length / 2 + a)
      expect(outline.halfZ).toBeCloseTo(spec.field.width / 2 + b)
      expect(outline.radius).toBeCloseTo(Math.min(a, b))
      // Perimeter of a rounded rectangle: 4·(halfX + halfZ) − (8 − 2π)·r.
      const path = outlinePath(outline)
      expect(path.length).toBeCloseTo(4 * (outline.halfX + outline.halfZ) - (8 - 2 * Math.PI) * outline.radius, 6)
      // Every point is halfX/halfZ away on the straight parts and r from its corner center on the curves.
      for (let s = 0; s < path.length; s += path.length / 97) {
        const p = path.at(s, 0)
        const dx = Math.max(0, Math.abs(p.x) - (outline.halfX - outline.radius))
        const dz = Math.max(0, Math.abs(p.z) - (outline.halfZ - outline.radius))
        expect(Math.hypot(dx, dz)).toBeCloseTo(outline.radius, 6)
      }
    })

    it('hung TRUSS_GAP under the roof, the chosen height, with room over the seats', () => {
      const roofY = Math.min(...spans.map(({ span }) => roofUnderside(span, roofLook(spec.roof))[0][1]))
      expect(outline.top).toBeLessThanOrEqual(roofY - TRUSS_GAP + 1e-6)
      expect(outline.top - outline.bottom).toBeLessThanOrEqual(HALO_HEIGHTS.medium + 1e-9)
      expect(outline.bottom).toBeGreaterThan(HEADROOM)
    })
  })
}

describe('band', () => {
  const halo = buildHalo(withHalo())!

  it('both faces made of screen panels facing their normals; inner face looks in and down, outer out and up', () => {
    expect(halo.panels.length % 2).toBe(0)
    const half = halo.panels.length / 2
    halo.panels.forEach((panel, i) => {
      expect(allTrianglesFaceTheirNormals(panel)).toBe(true)
      for (let k = 0; k < panel.positions.length; k += 3) {
        const [x, z] = [panel.positions[k], panel.positions[k + 2]]
        const [nx, ny, nz] = [panel.normals[k], panel.normals[k + 1], panel.normals[k + 2]]
        const outward = nx * x + nz * z
        if (i < half) {
          expect(outward).toBeLessThan(0)
          expect(ny).toBeCloseTo(-Math.sin(HALO_TILT))
        } else {
          expect(outward).toBeGreaterThan(0)
          expect(ny).toBeCloseTo(Math.sin(HALO_TILT))
        }
      }
      // Every panel shows the whole picture.
      expect(Math.min(...panel.uvs)).toBeCloseTo(0)
      expect(Math.max(...panel.uvs)).toBeCloseTo(1)
    })
  })

  it('the top of the inner face leans toward the field; the band is HALO_DEPTH thick', () => {
    const { outline } = halo
    const path = outlinePath(outline)
    const lean = (outline.top - outline.bottom) * Math.tan(HALO_TILT)
    expect(path.at(0, -lean).x).toBeCloseTo(outline.halfX - lean)
    expect(path.at(0, HALO_DEPTH).x).toBeCloseTo(outline.halfX + HALO_DEPTH)
    expect(allTrianglesFaceTheirNormals(halo.shell)).toBe(true)
  })

  it('truss between the band and the roof', () => {
    const count = halo.truss.length / 16
    expect(count).toBeGreaterThan(40)
    for (let i = 0; i < halo.truss.length; i += 16) {
      expect(halo.truss[i + 13]).toBeGreaterThan(halo.outline.top - 0.01)
      expect(halo.truss[i + 13]).toBeLessThan(halo.outline.top + TRUSS_GAP + 0.01)
    }
  })

  it('works with the retractable roof open or closed (it hangs from the fixed roof)', () => {
    for (const closed of [true, false]) {
      const spec = withHalo()
      spec.roof = { ...spec.roof, retractable: { closed } }
      expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
      expect(buildHalo(spec)?.outline).toEqual(halo.outline)
    }
  })

  it('none when not chosen', () => {
    expect(buildHalo(createDefaultSpec())).toBeNull()
  })
})
