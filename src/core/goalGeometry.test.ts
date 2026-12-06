import { describe, expect, it } from 'vitest'
import { BOX_DEPTH, buildGoal, GOAL_HEIGHT, GOAL_WIDTH, NET_MESH, NET_SLACK, POST_SIZE, VEIL_BAR, VEIL_DEPTH } from './goalGeometry'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { createDefaultSpec, type GoalNetStyle, stadiumSpecSchema } from './spec'

const STYLES: GoalNetStyle[] = ['box', 'veil']

/** Every thread of the net as [start, end]. */
function threads(lines: Float32Array): [number[], number[]][] {
  const out: [number[], number[]][] = []
  for (let i = 0; i < lines.length; i += 6) out.push([[...lines.slice(i, i + 3)], [...lines.slice(i + 3, i + 6)]])
  return out
}

describe('goals', () => {
  it('round posts and crossbar: official mouth (7.32 x 2.44 m inside the frame)', () => {
    const { frame } = buildGoal('box')
    expect(allTrianglesFaceTheirNormals(frame)).toBe(true)
    const { min, max } = meshBounds(frame)
    expect(max[2] - min[2]).toBeCloseTo(GOAL_WIDTH + 2 * POST_SIZE, 2)
    expect(max[1]).toBeCloseTo(GOAL_HEIGHT + POST_SIZE, 2)
    expect(min[1]).toBeCloseTo(0, 2)
  })

  for (const style of STYLES) {
    it(`${style}: the net hangs behind the goal line, on or above the grass, and never in front of the posts`, () => {
      const parts = buildGoal(style)
      expect(allTrianglesFaceTheirNormals(parts.supports)).toBe(true)
      expect(allTrianglesFaceTheirNormals(parts.net)).toBe(true)
      const { min, max } = meshBounds(parts.net)
      expect(min[0]).toBeGreaterThanOrEqual(POST_SIZE / 2) // behind the posts and the crossbar
      expect(min[1]).toBeGreaterThanOrEqual(0)
      expect(max[0]).toBeLessThan((style === 'box' ? BOX_DEPTH : VEIL_DEPTH) + 0.5)
      expect(max[2]).toBeLessThan(GOAL_WIDTH / 2 + 0.3)
      expect(min[2]).toBeGreaterThan(-GOAL_WIDTH / 2 - 0.3)
    })

    it(`${style}: threads do not stretch (each one at most its slack length)`, () => {
      for (const [a, b] of threads(buildGoal(style).netLines)) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
        // Knots are at most 1.5 mesh apart along the curves (resampling), times the slack.
        expect(length).toBeLessThan(NET_MESH * 1.5 * NET_SLACK[style] + 1e-3)
      }
    })
  }

  it('gravity: the top of the box net sags between the crossbar and the back frame', () => {
    const lines = threads(buildGoal('box').netLines)
    // Knots in the middle of the mouth (z near 0), over the flat top (x between 0.5 and 1).
    const topMiddle = lines.flat().filter((p) => Math.abs(p[2]) < 0.1 && p[0] > 0.5 && p[0] < 1)
    expect(topMiddle.length).toBeGreaterThan(0)
    expect(Math.min(...topMiddle.map((p) => p[1]))).toBeLessThan(GOAL_HEIGHT - 0.1)
  })

  it('veil: the net goes over the high bar behind the goal', () => {
    expect(meshBounds(buildGoal('veil').net).max[1]).toBeCloseTo(VEIL_BAR[1], 2)
    expect(meshBounds(buildGoal('box').net).max[1]).toBeCloseTo(GOAL_HEIGHT, 2)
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
