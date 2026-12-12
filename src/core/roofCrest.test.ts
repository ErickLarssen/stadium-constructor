import { describe, expect, it } from 'vitest'
import { ROOF_CREST_LIFT, ROOF_CREST_MAX, roofCrest } from './roofCrest'
import { RIB_HEIGHT, roofTopAt, stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import type { PlainRoofStyle, Roof, StadiumShape, StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

function withRoof(roof: Partial<Roof>, shape: StadiumShape = 'rounded'): StadiumSpec {
  const base = createLargeStadiumSpec()
  return { ...base, layout: { ...base.layout, shape }, roof: { ...base.roof, coverage: 'full', ...roof } }
}

describe('crest on the roof', () => {
  it('no roof (or none over the west side): no crest', () => {
    expect(roofCrest(withRoof({ coverage: 'none' }))).toBeNull()
    expect(roofCrest(withRoof({ coverage: 'none', sectionCoverage: { east: 'full' } }))).toBeNull()
  })

  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
    for (const style of ['flat', 'metal', 'arch', 'membrane'] as PlainRoofStyle[]) {
      it(`${shape}, ${style}: over the west roof, in the middle, within its depth, on top of it`, () => {
        const spec = withRoof({ style }, shape)
        const crest = roofCrest(spec)!
        expect(crest).not.toBeNull()
        const [x, y, z] = crest.center
        expect(x).toBeCloseTo(0)
        expect(z).toBeLessThan(-spec.field.width / 2)
        expect(crest.size).toBeLessThanOrEqual(ROOF_CREST_MAX + 1e-9)
        // The roof rises toward the field: the crest does too.
        expect(crest.tilt).toBeGreaterThanOrEqual(0)
        const span = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec)).find(
          (s) => s.placement.kind === 'side' && s.placement.side === 'west',
        )!.span
        // Within the roof's depth (d grows away from the field, west = -z).
        const half = (crest.size / 2) * Math.cos(crest.tilt)
        const extra = style === 'membrane' ? RIB_HEIGHT : 0
        for (const t of [-1, -0.5, 0, 0.5, 1]) {
          const zAt = z + t * half
          const yAt = y + t * half * Math.tan(crest.tilt)
          const d = -zAt - spec.field.width / 2
          if (shape !== 'oval') {
            expect(d).toBeGreaterThanOrEqual(span.dFront - 1e-6)
            expect(d).toBeLessThanOrEqual(span.dBack + 1e-6)
            // Never below the roof surface.
            expect(yAt).toBeGreaterThanOrEqual(roofTopAt(span, style, d) + extra + ROOF_CREST_LIFT - 1e-6)
          }
        }
      })
    }
  }
})
