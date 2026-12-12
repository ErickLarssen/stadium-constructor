import { describe, expect, it } from 'vitest'
import { stadiumBounds } from './cameraFraming'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { buildRetractableRoof, hasRetractableSupport, PANEL_OVERLAP } from './retractableRoof'
import { roofTopAt, roofTopHeight, stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, type PlainRoofStyle, stadiumSpecSchema, type StadiumShape } from './spec'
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
    for (const style of ['flat', 'arch', 'membrane'] as PlainRoofStyle[]) {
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

describe('retractable roof skirts', () => {
  for (const style of ['flat', 'metal', 'arch', 'membrane'] as PlainRoofStyle[]) {
    it(`${style}: hang from the closed panels down into the roofs under their edges`, () => {
      const layout = resolvePlanLayout(spec)
      const spans = stadiumRoofSpans(tiers, { coverage: 'full' }, layout)
      const parts = buildRetractableRoof(spans, spec.field, layout, style)!
      expect(allTrianglesFaceTheirNormals(parts.skirts)).toBe(true)
      const skirts = meshBounds(parts.skirts)
      const panels = parts.panels.map(meshBounds)
      const panelBottom = Math.min(...panels.map((b) => b.min[1]))
      // Up to the panels, inside the closed outline.
      expect(skirts.max[1]).toBeCloseTo(panelBottom)
      expect(skirts.min[2]).toBeGreaterThanOrEqual(panels[0].min[2] - 1e-6)
      expect(skirts.max[2]).toBeLessThanOrEqual(panels[1].max[2] + 1e-6)
      // Down below the top of the lowest roof under an edge (no gap left).
      const west = spans.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
      expect(skirts.min[1]).toBeLessThan(roofTopAt(west.span, style, west.span.dFront + PANEL_OVERLAP))
      expect(skirts.min[1]).toBeLessThan(panelBottom - 1)
    })
  }

  it('no skirt at an end without a roof behind the goal', () => {
    const layout = resolvePlanLayout(spec)
    const spans = stadiumRoofSpans(tiers, { coverage: 'full', sectionCoverage: { north: 'none', south: 'none' } }, layout)
    const parts = buildRetractableRoof(spans, spec.field, layout)!
    const panels = meshBounds(parts.panels[0])
    // Only the two long skirts: none at the panel ends (x = ±halfX) across the opening.
    const skirts = parts.skirts.positions
    for (let i = 0; i < skirts.length; i += 3) {
      const atEnd = Math.abs(Math.abs(skirts[i]) - panels.max[0]) < 0.2
      const inMiddle = skirts[i + 2] > panels.min[2] + 1 && skirts[i + 2] < meshBounds(parts.panels[1]).max[2] - 1
      expect(atEnd && inMiddle).toBe(false)
    }
  })
})
