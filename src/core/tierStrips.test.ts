import { describe, expect, it } from 'vitest'
import { BOARD_HEIGHT, BOARD_LENGTH } from './adBoards'
import { buildStandColumns } from './standGeometry'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import { buildStripPanels, hasTierStrip, STRIP_HEIGHT, STRIP_MIN_HEIGHT, stripBand } from './tierStrips'

function upperSections(shape: StadiumShape) {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  return tiers
    .filter(hasTierStrip)
    .flatMap((tier) => tier.sections.filter((s) => isSectionBuilt(s, layout)).map((s) => ({ tier, path: sectionPlan(s.placement, layout, spec.field).path })))
}

describe('LED strips between tiers', () => {
  it('only on upper tiers', () => {
    expect(hasTierStrip({ level: 0 })).toBe(false)
    expect(hasTierStrip({ level: 1 })).toBe(true)
  })

  it('sits on the front wall of the tier, just below its top, at most STRIP_HEIGHT tall', () => {
    const [{ tier }] = upperSections('rounded')
    const band = stripBand(tier)!
    const first = buildStandColumns(tier)[0]
    expect(band.top).toBeLessThan(first.top)
    expect(band.bottom).toBeGreaterThanOrEqual(first.bottom - 1e-9)
    expect(band.top - band.bottom).toBeLessThanOrEqual(STRIP_HEIGHT + 1e-9)
    expect(band.d).toBeLessThan(first.dStart)
  })

  it('no strip when the front wall is too low', () => {
    const [{ tier }] = upperSections('rounded')
    // A tier standing on the ground right at the field: its front wall is tiny.
    expect(stripBand({ ...tier, baseHeight: STRIP_MIN_HEIGHT / 2, supportFrom: undefined, boxBand: undefined })).toBeUndefined()
  })

  for (const shape of ['rounded', 'oval', 'square'] as StadiumShape[]) {
    it(`${shape}: panels with the board proportions, facing the field, texture 0..1`, () => {
      for (const { tier, path } of upperSections(shape)) {
        const band = stripBand(tier)
        if (!band) continue
        const panels = buildStripPanels(tier, path)
        expect(panels.length).toBeGreaterThan(0)
        for (const panel of panels) {
          expect(panel.uvs.length / 2).toBe(panel.positions.length / 3)
          for (const u of panel.uvs) {
            expect(u).toBeGreaterThanOrEqual(-1e-6)
            expect(u).toBeLessThanOrEqual(1 + 1e-6)
          }
          // Every triangle faces its normal; every normal is horizontal and points toward the field (-d).
          for (let i = 0; i < panel.positions.length; i += 9) {
            const p = (j: number) => [panel.positions[i + j * 3], panel.positions[i + j * 3 + 1], panel.positions[i + j * 3 + 2]]
            const [a, b, c] = [p(0), p(1), p(2)]
            const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
            const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
            const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
            const normal = [panel.normals[i], panel.normals[i + 1], panel.normals[i + 2]]
            expect(n[0] * normal[0] + n[1] * normal[1] + n[2] * normal[2]).toBeGreaterThan(0)
            expect(normal[1]).toBe(0)
          }
        }
        // Panel length close to the board proportion (text not stretched much).
        const height = band.top - band.bottom
        const ideal = (height * BOARD_LENGTH) / BOARD_HEIGHT
        const first = panels[0]
        let width = 0
        for (let i = 0; i < first.positions.length; i += 18) {
          width += Math.hypot(first.positions[i + 3] - first.positions[i], first.positions[i + 5] - first.positions[i + 2])
        }
        expect(width / ideal).toBeGreaterThan(0.6)
        expect(width / ideal).toBeLessThan(1.6)
      }
    })
  }

  it('text reads left to right from the field (u grows to the viewer\'s right)', () => {
    // East side (local frame = straight path along +x, d = +z away from the field).
    const [{ tier, path }] = upperSections('rounded')
    const [panel] = buildStripPanels(tier, path)
    // Viewer looks toward +z (outward); their right is -x.
    let leftU = 0
    let rightU = 0
    let leftX = Infinity
    let rightX = -Infinity
    for (let i = 0; i < panel.positions.length / 3; i++) {
      const x = panel.positions[i * 3]
      if (x < leftX) [leftX, rightU] = [x, panel.uvs[i * 2]]
      if (x > rightX) [rightX, leftU] = [x, panel.uvs[i * 2]]
    }
    // Smallest x is the viewer's right: u should be 1 there.
    expect(rightU).toBeCloseTo(1)
    expect(leftU).toBeCloseTo(0)
  })

  it('schema: tierStrips is an optional "true" on the boards', () => {
    const spec = {
      ...createDefaultSpec(),
      boards: { kind: 'static' as const, texts: ['A'], background: '#000000', textColor: '#ffffff', tierStrips: true as const },
    }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
  })
})
