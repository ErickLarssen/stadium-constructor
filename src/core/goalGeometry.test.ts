import { describe, expect, it } from 'vitest'
import { BOX_DEPTH, buildGoal, GOAL_HEIGHT, GOAL_WIDTH, netProfile, POST_SIZE, VEIL_BAR, VEIL_DEPTH } from './goalGeometry'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { createDefaultSpec, type GoalNetStyle, stadiumSpecSchema } from './spec'

const STYLES: GoalNetStyle[] = ['box', 'veil']

describe('goals', () => {
  it('posts and crossbar: official mouth (7.32 x 2.44 m inside the frame)', () => {
    const { frame } = buildGoal('box')
    expect(allTrianglesFaceTheirNormals(frame)).toBe(true)
    const { min, max } = meshBounds(frame)
    // Outside of the frame = mouth + one post on each side.
    expect(max[2] - min[2]).toBeCloseTo(GOAL_WIDTH + 2 * POST_SIZE)
    expect(max[1]).toBeCloseTo(GOAL_HEIGHT + POST_SIZE)
    expect(min[1]).toBeCloseTo(0)
  })

  for (const style of STYLES) {
    it(`${style}: the net goes from the crossbar back to the ground, behind the goal line`, () => {
      const parts = buildGoal(style)
      expect(allTrianglesFaceTheirNormals(parts.supports)).toBe(true)
      expect(allTrianglesFaceTheirNormals(parts.net)).toBe(true)
      const profile = netProfile(style)
      expect(profile[0]).toEqual([0, GOAL_HEIGHT])
      expect(profile[profile.length - 1][1]).toBeCloseTo(0)
      const net = meshBounds(parts.net)
      expect(net.min[0]).toBeGreaterThanOrEqual(-1e-9) // never in front of the goal line
      expect(net.max[0]).toBeCloseTo(style === 'box' ? BOX_DEPTH : VEIL_DEPTH)
      // The grid lines stay inside the net.
      const lines = parts.netLines
      expect(lines.length % 6).toBe(0)
      expect(lines.length / 6).toBeGreaterThan(100)
      for (let i = 0; i < lines.length; i += 3) {
        expect(lines[i]).toBeGreaterThanOrEqual(-1e-6)
        expect(lines[i]).toBeLessThanOrEqual(net.max[0] + 1e-6)
        expect(lines[i + 1]).toBeLessThanOrEqual(net.max[1] + 1e-6)
        expect(Math.abs(lines[i + 2])).toBeLessThanOrEqual(net.max[2] + 1e-6)
      }
    })
  }

  it('veil: the net rises to the high bar behind the goal', () => {
    expect(meshBounds(buildGoal('veil').net).max[1]).toBeCloseTo(VEIL_BAR[1])
    expect(meshBounds(buildGoal('box').net).max[1]).toBeCloseTo(GOAL_HEIGHT)
  })

  it('schema: optional block', () => {
    const spec = createDefaultSpec()
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    spec.goals = { netStyle: 'veil', netColor: '#ff0000' }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    spec.goals = { netStyle: 'round' as never, netColor: '#ff0000' }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })
})
