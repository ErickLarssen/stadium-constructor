// Phase 27, step 2: the railing at the front of the stands, and the stand finish block.
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { type MeshData, polylineLength } from './meshBuilder'
import { buildRailingParts, POST_MATRIX_SIZE, RAILING_HEIGHT } from './railingGeometry'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type RailingStyle, type StadiumSpec } from './spec'
import { applyTransform, buildStepProfile, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { tunnelCut } from './tunnelGeometry'

const STYLES: RailingStyle[] = ['glass', 'metal', 'concrete']

function heights(mesh: MeshData): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (let i = 1; i < mesh.positions.length; i += 3) {
    min = Math.min(min, mesh.positions[i])
    max = Math.max(max, mesh.positions[i])
  }
  return { min, max }
}

describe('railing at the front of the stands (phase 27, step 2)', () => {
  const spec = createLargeStadiumSpec()
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const west = { kind: 'side', side: 'west' } as const

  it.each(STYLES)('stands on the first row and is 0.80 m tall, in every tier (%s)', (style) => {
    for (const tier of tiers) {
      const own = tierAt(tier, west)
      const floor = buildStepProfile(own)[0].y
      const parts = buildRailingParts(style, own, sectionPlan(west, layout, spec.field).path)
      const mesh = style === 'metal' ? parts.rails : parts.panel
      const { min, max } = heights(style === 'glass' ? parts.rails : mesh)
      expect(max).toBeCloseTo(floor + RAILING_HEIGHT, 5)
      if (style !== 'glass') expect(min).toBeCloseTo(style === 'metal' ? floor + 0.4 - 0.0125 : floor, 5)
      expect(heights(parts.panel.positions.length ? parts.panel : parts.rails).min).toBeGreaterThanOrEqual(floor - 1e-9)
    }
  })

  it('metal: posts along the edge, about every 1.5 m, from the floor to the top', () => {
    const own = tierAt(tiers[0], west)
    const parts = buildRailingParts('metal', own, sectionPlan(west, layout, spec.field).path)
    const count = parts.posts.length / POST_MATRIX_SIZE
    const length = polylineLength(sectionPlan(west, layout, spec.field).path(own.setback))
    expect(count).toBeGreaterThan(length / 1.5 - 2)
    expect(count).toBeLessThan(length / 1.5 + 3)
    const floor = buildStepProfile(own)[0].y
    // Matrix: height scale at [5], center height at [13].
    expect(parts.posts[5]).toBeCloseTo(RAILING_HEIGHT, 5)
    expect(parts.posts[13]).toBeCloseTo(floor + RAILING_HEIGHT / 2, 5)
  })

  it('the railings of a side and its corner meet (no gap at the joint)', () => {
    const side = { kind: 'side', side: 'north' } as const
    const corner = { kind: 'corner', corner: 'ne' } as const
    const tier = tiers[0]
    const ends = (placement: typeof side | typeof corner) => {
      const own = tierAt(tier, placement)
      const points = sectionPlan(placement, layout, spec.field).path(own.setback)
      return [points[0], points[points.length - 1]].map((p) => applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]]))
    }
    const gap = Math.min(...ends(side).flatMap((a) => ends(corner).map((b) => Math.hypot(a[0] - b[0], a[2] - b[2]))))
    expect(gap).toBeLessThan(0.01)
  })

  it('stops at the opening of the dressing-room tunnel', () => {
    const withTunnel: StadiumSpec = { ...spec, tiers: spec.tiers.map((t) => (t.level === 0 ? { ...t, tunnel: { kind: 'fixed', position: 'side' } } : t)) }
    const tier = resolveTiers(withTunnel.tiers)[0]
    const own = tierAt(tier, west)
    const path = sectionPlan(west, resolvePlanLayout(withTunnel), withTunnel.field).path
    const whole = buildRailingParts('metal', own, path)
    const cut = buildRailingParts('metal', own, path, tunnelCut(own, west, path))
    const xs = (posts: Float32Array) => Array.from({ length: posts.length / POST_MATRIX_SIZE }, (_, i) => posts[i * POST_MATRIX_SIZE + 12])
    // Without the cut there is a post near x = 0; with it, none in the 6.8 m opening.
    expect(Math.min(...xs(whole.posts).map(Math.abs))).toBeLessThan(1)
    expect(Math.min(...xs(cut.posts).map(Math.abs))).toBeGreaterThan(3)
  })

  it('the finish block is optional, checked, and does not change the capacity', () => {
    const plain = createDefaultSpec()
    expect(stadiumSpecSchema.safeParse(plain).success).toBe(true)
    const finished = { ...plain, standFinish: { concrete: '#808080', parapet: '#123456', railing: 'glass' as const } }
    expect(stadiumSpecSchema.safeParse(finished).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...plain, standFinish: { railing: 'wood' } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...plain, standFinish: { concrete: 'grey' } }).success).toBe(false)
    expect(computeCapacity(finished)).toBe(computeCapacity(plain))
  })
})
