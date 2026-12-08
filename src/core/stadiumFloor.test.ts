import { describe, expect, it } from 'vitest'
import { pitHoles } from './benchGeometry'
import { DEFAULT_BENCHES } from './benches'
import { createDefaultSpec, type StadiumShape, type StadiumSpec } from './spec'
import { insideOutline, stadiumFloorOutline } from './stadiumFloor'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const withShape = (shape: StadiumShape): StadiumSpec => {
  const spec = createLargeStadiumSpec()
  return { ...spec, layout: { ...spec.layout, shape } }
}

describe('stadium floor', () => {
  for (const shape of ['rounded', 'square', 'rectangular', 'oval'] as StadiumShape[]) {
    it(`${shape}: the edge is the first row of the lower tier, all around the field`, () => {
      const spec = withShape(shape)
      const outline = stadiumFloorOutline(spec)!
      const setback = resolveTiers(spec.tiers).find((t) => t.level === 0)!.setback
      const { length, width } = spec.field
      expect(outline.length).toBeGreaterThanOrEqual(8)
      // The field and the room up to the first row are inside.
      expect(insideOutline(outline, 0, 0)).toBe(true)
      expect(insideOutline(outline, length / 2 + setback * 0.9, 0)).toBe(true)
      expect(insideOutline(outline, 0, -(width / 2 + setback * 0.9))).toBe(true)
      expect(insideOutline(outline, length / 2 + 1, width / 2 + 1)).toBe(true)
      // It ends at the first row: just past its farthest point, outside.
      const farX = Math.max(...outline.map(([x]) => Math.abs(x)))
      const farZ = Math.max(...outline.map(([, z]) => Math.abs(z)))
      expect(farX).toBeGreaterThanOrEqual(length / 2 + setback - 1e-6)
      expect(farZ).toBeGreaterThanOrEqual(width / 2 + setback - 1e-6)
      expect(insideOutline(outline, 0, farZ + 1)).toBe(false)
      expect(insideOutline(outline, farX + 1, 0)).toBe(false)
      // Straight sides: exactly at the setback.
      if (shape !== 'oval') expect(farZ).toBeCloseTo(width / 2 + setback)
    })
  }

  it('the pits of sunken benches are inside the floor', () => {
    const spec: StadiumSpec = { ...createLargeStadiumSpec(), benches: { ...DEFAULT_BENCHES, style: 'sunken' } }
    const holes = pitHoles(spec)
    expect(holes.length).toBe(2)
    const outline = stadiumFloorOutline(spec)!
    for (const h of holes) for (const x of [h.xMin, h.xMax]) for (const z of [h.zNear, h.zFar]) expect(insideOutline(outline, x, z)).toBe(true)
  })

  it('no lower tier: no floor', () => {
    expect(stadiumFloorOutline({ ...createDefaultSpec(), tiers: [] })).toBeNull()
  })
})
