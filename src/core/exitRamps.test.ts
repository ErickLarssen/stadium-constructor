import { describe, expect, it } from 'vitest'
import { buildExitRamps, RAMP_OUTER_RADIUS, RAMP_SLOPE, rampCenter, rampTurns } from './exitRamps'
import { buildStairTowers, exitAnchors } from './exitStairs'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { createDefaultSpec, stadiumSpecSchema } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

describe('helical ramps', () => {
  it('none unless chosen; stairs and ramps never together', () => {
    const spec = createLargeStadiumSpec()
    expect(buildExitRamps(spec).positions.length).toBe(0)
    expect(buildExitRamps({ ...spec, exits: 'stairs' }).positions.length).toBe(0)
    expect(buildStairTowers({ ...spec, exits: 'ramps' }).concrete.length).toBe(0)
  })

  it('from the ground to the top of the stand, faces outward', () => {
    const spec = { ...createLargeStadiumSpec(), exits: 'ramps' as const }
    const mesh = buildExitRamps(spec)
    expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
    const bounds = meshBounds(mesh)
    expect(bounds.min[1]).toBeCloseTo(0)
    const top = Math.max(...exitAnchors(spec).map((a) => a.height))
    expect(bounds.max[1]).toBeLessThanOrEqual(top + 1.2)
  })

  it('accessible slope: one turn climbs 2π·6 m / 12', () => {
    expect(rampTurns(2 * Math.PI * 6 * RAMP_SLOPE)).toBeCloseTo(1)
  })

  it('outside the stand: the ramp never reaches back over its anchor', () => {
    for (const anchor of exitAnchors(createLargeStadiumSpec())) {
      const [cx, cz] = rampCenter(anchor)
      const distance = (cx - anchor.x) * anchor.ux + (cz - anchor.z) * anchor.uz
      expect(distance).toBeGreaterThan(RAMP_OUTER_RADIUS)
    }
  })

  it('schema accepts the choice', () => {
    expect(stadiumSpecSchema.safeParse({ ...createDefaultSpec(), exits: 'ramps' }).success).toBe(true)
  })
})
