import { describe, expect, it } from 'vitest'
import { buildStairTowers, exitAnchors, FLIGHT_STEPS, flightCount, MAX_EXIT_STEP_RISE, MIN_TOWER_HEIGHT } from './exitStairs'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

describe('flights', () => {
  it('enough flights so no step is taller than the limit', () => {
    for (const height of [3, 10, 25.3, 48]) {
      const flights = flightCount(height)
      expect(height / flights / FLIGHT_STEPS).toBeLessThanOrEqual(MAX_EXIT_STEP_RISE + 1e-9)
      expect(height / (flights - 1 || 1) / FLIGHT_STEPS).toBeGreaterThan(flights > 1 ? MAX_EXIT_STEP_RISE : 0)
    }
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  it(`${shape}: one tower per corner, outside the stands, one per quarter`, () => {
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

describe('towers', () => {
  it('none unless chosen; then concrete and rails, nothing below the ground or above the top', () => {
    const spec = createLargeStadiumSpec()
    expect(buildStairTowers(spec).concrete.length).toBe(0)
    const towers = buildStairTowers({ ...spec, exits: 'stairs' })
    expect(towers.concrete.length).toBeGreaterThan(0)
    expect(towers.rails.length).toBeGreaterThan(0)
    const top = Math.max(...exitAnchors(spec).map((a) => a.height))
    for (let i = 0; i < towers.concrete.length; i += 16) {
      const y = towers.concrete[i + 13]
      const h = towers.concrete[i + 5]
      expect(y - h / 2).toBeGreaterThanOrEqual(-1e-6)
      expect(y + h / 2).toBeLessThanOrEqual(top + 1.01)
    }
  })

  it('no tower where there is no stand', () => {
    const spec = createDefaultSpec()
    spec.tiers = []
    expect(exitAnchors(spec)).toHaveLength(0)
  })

  it('schema accepts the choice', () => {
    expect(stadiumSpecSchema.safeParse({ ...createDefaultSpec(), exits: 'stairs' }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...createDefaultSpec(), exits: 'elevators' }).success).toBe(false)
  })
})
