import { describe, expect, it } from 'vitest'
import { stadiumBounds } from './cameraFraming'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { buildRetractableRoof, hasRetractableSupport, PANEL_OVERLAP } from './retractableRoof'
import { roofTopHeight, stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, type RoofStyle, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const spec = createLargeStadiumSpec()
const tiers = resolveTiers(spec.tiers)

describe('retractable roof', () => {
  it('needs a roof on both touchline sides', () => {
    expect(hasRetractableSupport(stadiumRoofSpans(tiers, { coverage: 'full' }))).toBe(true)
    expect(hasRetractableSupport(stadiumRoofSpans(tiers, { coverage: 'full', sectionCoverage: { east: 'none' } }))).toBe(false)
    expect(buildRetractableRoof(stadiumRoofSpans(tiers, { coverage: 'full', sectionCoverage: { west: 'none' } }), spec.field)).toBeNull()
  })

  for (const shape of ['rounded', 'square', 'oval'] as StadiumShape[]) {
    for (const style of ['flat', 'arch', 'membrane'] as RoofStyle[]) {
      it(`${shape} / ${style}: closed panels cover the opening above every roof; open, they go back over the side roofs`, () => {
        const layout = resolvePlanLayout({ ...spec, layout: { ...spec.layout, shape } })
        const spans = stadiumRoofSpans(tiers, { coverage: 'full' }, layout)
        const parts = buildRetractableRoof(spans, spec.field, layout, style)!
        for (const mesh of [parts.rails, ...parts.panels, ...parts.ribs]) expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
        const roofTop = Math.max(...spans.map(({ span }) => roofTopHeight(span, style)))
        const [west, east] = parts.panels.map(meshBounds)
        // Above every roof.
        expect(west.min[1]).toBeGreaterThan(roofTop)
        // Closed: they meet in the middle and cover the field (and past its ends).
        expect(west.max[2]).toBeCloseTo(east.min[2])
        expect(west.min[2]).toBeLessThan(-spec.field.width / 2)
        expect(east.max[2]).toBeGreaterThan(spec.field.width / 2)
        expect(west.max[0]).toBeGreaterThan(spec.field.length / 2)
        // Open: each panel slides past the edge of the opening, onto its side.
        expect(parts.slide[0]).toBeLessThan(0)
        expect(west.max[2] + parts.slide[0]).toBeLessThanOrEqual(west.min[2] + PANEL_OVERLAP + 1e-6)
        expect(east.min[2] + parts.slide[1]).toBeGreaterThanOrEqual(east.max[2] - PANEL_OVERLAP - 1e-6)
        // The rails carry the panels all the way (closed and open).
        const rails = meshBounds(parts.rails)
        expect(rails.min[2]).toBeLessThanOrEqual(west.min[2] + parts.slide[0] + 1e-6)
        expect(rails.max[2]).toBeGreaterThanOrEqual(east.max[2] + parts.slide[1] - 1e-6)
        expect(parts.top).toBeGreaterThan(roofTop)
      })
    }
  }

  it('the camera framing makes room for it', () => {
    const s = createLargeStadiumSpec()
    s.roof = { ...s.roof, coverage: 'full' }
    const without = stadiumBounds(s)
    s.roof = { ...s.roof, retractable: { closed: true } }
    expect(stadiumBounds(s).height).toBeGreaterThan(without.height)
  })

  it('schema', () => {
    const s = createDefaultSpec()
    s.roof = { ...s.roof, retractable: { closed: false } }
    expect(stadiumSpecSchema.safeParse(s).success).toBe(true)
  })
})
