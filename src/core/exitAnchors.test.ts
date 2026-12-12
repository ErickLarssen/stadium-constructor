import { describe, expect, it } from 'vitest'
import { exitAnchors, MIN_TOWER_HEIGHT } from './exitAnchors'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  it(`${shape}: one anchor per corner, outside the stands, one per quarter`, () => {
    const spec = createLargeStadiumSpec()
    spec.layout = { ...spec.layout, shape }
    const anchors = exitAnchors(spec)
    expect(anchors).toHaveLength(4)
    const quarters = new Set(anchors.map((a) => `${Math.sign(a.x)}${Math.sign(a.z)}`))
    expect(quarters.size).toBe(4)
    for (const a of anchors) {
      expect(a.height).toBeGreaterThanOrEqual(MIN_TOWER_HEIGHT)
      // Outward points away from the field.
      expect(a.x * a.ux + a.z * a.uz).toBeGreaterThan(0)
      expect(Math.abs(a.x)).toBeGreaterThan(spec.field.length / 2)
      expect(Math.abs(a.z)).toBeGreaterThan(spec.field.width / 2)
    }
  })
}

describe('limits', () => {
  it('nothing where there is no stand', () => {
    const spec = createDefaultSpec()
    spec.tiers = []
    expect(exitAnchors(spec)).toHaveLength(0)
  })

  it('the outside stairs are gone: the schema refuses them (old stadiums are converted first)', () => {
    expect(stadiumSpecSchema.safeParse({ ...createDefaultSpec(), exits: 'stairs' }).success).toBe(false)
  })
})
