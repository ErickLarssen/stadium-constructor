import { describe, expect, it } from 'vitest'
import { benchIssues } from './benches'
import { buildFrontRing, cOverFrontRing, withFrontRing } from './frontRing'
import { buildFrontRingParts, uncovered } from './frontRingGeometry'
import { createDefaultSpec, createTierSections, type StadiumSpec } from './spec'
import { PARAPET_HEIGHT } from './boxGeometry'

function ringSpec(setback = 12, base = 4): StadiumSpec {
  const spec = createDefaultSpec()
  spec.layout = { ...spec.layout, shape: 'oval', track: { ...spec.layout.track, enabled: true } }
  spec.tiers = [{ ...spec.tiers[0], baseHeight: base, sections: createTierSections('tier-0', true, true) }]
  const on = withFrontRing(spec, true)
  return { ...on, layout: { ...on.layout, frontRing: { ...on.layout.frontRing!, setback } } }
}

/** Highest point (y) of a mesh. */
function top(data: { positions: ArrayLike<number> }): number {
  let max = -Infinity
  for (let i = 1; i < data.positions.length; i += 3) max = Math.max(max, data.positions[i])
  return max
}

describe('uncovered (the parts of a row the row behind does not reach)', () => {
  it('cuts the covered middle out', () => {
    expect(uncovered([-50, 50], [[-40, 40]])).toEqual([
      [-50, -40],
      [40, 50],
    ])
  })
  it('nothing in front: all of it; fully covered: nothing', () => {
    expect(uncovered([0, 1], [])).toEqual([[0, 1]])
    expect(uncovered([0, 1], [[-1, 2]])).toEqual([])
  })
  it('two pieces behind leave the gap between them open', () => {
    expect(uncovered([0, 10], [
      [0, 3],
      [7, 10],
    ])).toEqual([[3, 7]])
  })
})

describe('buildFrontRingParts', () => {
  const spec = ringSpec()
  const ring = buildFrontRing(spec)!

  it('every section has concrete and guard walls, below the first old row plus the guard', () => {
    for (const section of ring.sections) {
      const parts = buildFrontRingParts(section, ring.tier)
      expect(parts.steps.positions.length).toBeGreaterThan(0)
      expect(parts.parapet.positions.length).toBeGreaterThan(0)
      const last = section.rows[section.rows.length - 1]
      expect(top(parts.steps)).toBeCloseTo(last.y, 6)
      expect(top(parts.parapet)).toBeCloseTo(last.y + PARAPET_HEIGHT, 6)
    }
  })

  it('stays light: a few thousand triangles for the whole ring', () => {
    let triangles = 0
    for (const section of ring.sections) {
      const parts = buildFrontRingParts(section, ring.tier)
      triangles += (parts.steps.positions.length + parts.parapet.positions.length) / 9
    }
    expect(triangles).toBeLessThan(20000)
  })
})

describe('cOverFrontRing (view of the old rows over the new ring)', () => {
  const spec = ringSpec(8, 1)
  const ring = buildFrontRing(spec)!
  // Behind the north goal, on the long axis, where the old oval is.
  const x = spec.field.length / 2 + 8 + 30 + 0.4

  it('the first old row (eye 1,2 m above 2,8 m) does not see the goal line over the new rows', () => {
    expect(cOverFrontRing(ring, spec.field, x, 0, ring.oldFront + 1.2)).toBeLessThan(60)
  })
  it('a much higher eye does', () => {
    expect(cOverFrontRing(ring, spec.field, x, 0, 20)).toBeGreaterThan(60)
  })
  it('no new row in front: nothing in the way', () => {
    const offSides = { ...spec, tiers: [{ ...spec.tiers[0], sections: createTierSections('tier-0', true, false) }] }
    const noCorners = buildFrontRing(offSides)!
    // In front of the north-east field corner there is no new row (no corner section).
    expect(cOverFrontRing(noCorners, spec.field, 70, 50, 3)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('benches with the new ring', () => {
  it('cannot be in the stand', () => {
    const spec = { ...ringSpec(), benches: { style: 'stand' as const, seats: 12, distance: 8 } }
    expect(benchIssues(spec as StadiumSpec).some((issue) => issue.includes('junto ao campo'))).toBe(true)
  })
})
