import { describe, expect, it } from 'vitest'
import { exitAnchors, towerFootprint, TOWER_GAP } from './exitStairs'
import { rampCenter, RAMP_OUTER_RADIUS } from './exitRamps'
import {
  buildFloodlights,
  FIELD_CLEARANCE,
  FLOODLIGHT_CLEARANCE,
  LAMP_COLUMNS,
  LAMP_ROWS,
  MAST_OVER_STADIUM,
  MIN_MAST_HEIGHT,
  SPREAD_MARGIN,
  stadiumTop,
  towerFeet,
} from './floodlights'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

function withTowers(shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.lighting = { floodlights: 'towers' }
  return spec
}

describe('spec', () => {
  it('accepts towers, refuses unknown styles', () => {
    expect(stadiumSpecSchema.safeParse(withTowers()).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withTowers(), lighting: { floodlights: 'lasers' } }).success).toBe(false)
  })

  it('none without the lighting block', () => {
    expect(buildFloodlights(createLargeStadiumSpec()).towers).toEqual([])
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}: towers`, () => {
    const spec = withTowers(shape)
    const lights = buildFloodlights(spec)

    it('four towers, one per corner, outside the stand and past the exit stairs and ramps', () => {
      expect(lights.towers).toHaveLength(4)
      const anchors = exitAnchors(spec, 0)
      for (const tower of lights.towers) {
        const anchor = anchors.find((a) => Math.sign(a.x) === Math.sign(tower.x) && Math.sign(a.z) === Math.sign(tower.z))!
        expect(anchor).toBeDefined()
        // On the diagonal, FLOODLIGHT_CLEARANCE out.
        expect(Math.hypot(tower.x - anchor.x, tower.z - anchor.z)).toBeCloseTo(FLOODLIGHT_CLEARANCE)
        // Beyond the ramp (its outer circle) and the stair tower, with room to spare.
        const [cx, cz] = rampCenter(anchor)
        expect(Math.hypot(tower.x - cx, tower.z - cz)).toBeGreaterThan(RAMP_OUTER_RADIUS + 3)
        expect(FLOODLIGHT_CLEARANCE).toBeGreaterThan(TOWER_GAP + towerFootprint().depth + 3)
      }
    })

    it('taller than the stadium, lamps facing the field', () => {
      const top = stadiumTop(spec)
      for (const tower of lights.towers) {
        expect(tower.head[1]).toBeCloseTo(Math.max(MIN_MAST_HEIGHT, top + MAST_OVER_STADIUM))
        // The aim points from the head to the center of the field.
        const toCenter = [-tower.head[0], -tower.head[1], -tower.head[2]]
        const length = Math.hypot(...toCenter)
        const dot = tower.aim.reduce((sum, v, i) => sum + v * toCenter[i], 0) / length
        expect(dot).toBeCloseTo(1)
      }
      expect(lights.lamps.length / 16).toBe(4 * LAMP_ROWS * LAMP_COLUMNS)
      expect(lights.glows.length / 3).toBe(4 * LAMP_ROWS * LAMP_COLUMNS)
      expect(lights.steel.length / 16).toBe(8)
      // Every lamp is in front of its head (toward the field).
      for (let i = 0; i < lights.glows.length / 3; i++) {
        const tower = lights.towers[Math.floor(i / (LAMP_ROWS * LAMP_COLUMNS))]
        const offset = [0, 1, 2].map((k) => lights.glows[i * 3 + k] - tower.head[k])
        expect(offset.reduce((sum, v, k) => sum + v * tower.aim[k], 0)).toBeGreaterThan(0)
      }
    })
  })
}

describe('without stands', () => {
  it('the towers stand beyond the corners of the field', () => {
    const spec = { ...createDefaultSpec(), tiers: [], lighting: { floodlights: 'towers' as const } }
    const feet = towerFeet(spec)
    expect(feet).toHaveLength(4)
    for (const [x, z] of feet) {
      const corner = [(Math.sign(x) * spec.field.length) / 2, (Math.sign(z) * spec.field.width) / 2]
      expect(Math.hypot(x - corner[0], z - corner[1])).toBeCloseTo(FIELD_CLEARANCE)
    }
    expect(buildFloodlights(spec).towers[0].head[1]).toBe(MIN_MAST_HEIGHT)
  })
})

describe('cone of light', () => {
  it('reaches the corners of the field and of the stands, and not far beyond', () => {
    const spec = withTowers()
    const lights = buildFloodlights(spec)
    const anchors = exitAnchors(spec, 0)
    const points = [
      [spec.field.length / 2, 0, spec.field.width / 2],
      [-spec.field.length / 2, 0, -spec.field.width / 2],
      ...anchors.map((a) => [a.x, 0, a.z]),
    ]
    for (const tower of lights.towers) {
      for (const p of points) {
        const v = [p[0] - tower.head[0], p[1] - tower.head[1], p[2] - tower.head[2]]
        const angle = Math.acos(v.reduce((sum, x, i) => sum + x * tower.aim[i], 0) / Math.hypot(...v))
        expect(angle).toBeLessThanOrEqual(tower.spread - SPREAD_MARGIN + 1e-9)
      }
      expect(tower.spread).toBeLessThan(Math.PI / 3)
    }
  })
})
