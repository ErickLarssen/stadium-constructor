import { describe, expect, it } from 'vitest'
import { BOX_WIDTH } from './boxGeometry'
import { boxWallCount, boxWallShape, buildBoxWallParts, isBoxWallActive, stadiumBoxWalls } from './boxWall'
import { computeCapacity } from './capacity'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { placementKey, sectionSchema, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { BOX_CLEAR_HEIGHT, BOX_DEPTH, BOX_MIN_GAP, resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'
import { polylineLength } from './meshBuilder'

const WALL = { floors: 3, style: 'glass' } as const

/** Large stadium with a wall at the east of the lower tier; `alone` turns the tiers above off there. */
function wallStadium(alone = true): StadiumSpec {
  const spec = createLargeStadiumSpec()
  return {
    ...spec,
    tiers: spec.tiers.map((tier) => ({
      ...tier,
      sections: tier.sections.map((s) => {
        if (placementKey(s.placement) !== 'east') return s
        if (tier.level === 0) return { ...s, boxWall: WALL }
        return alone ? { ...s, enabled: false } : s
      }),
    })),
  }
}

describe('paredão de camarotes (phase 26, step 4)', () => {
  it('floors are stacked right behind the last row, from the height of the top row', () => {
    const lower = resolveTiers(createLargeStadiumSpec().tiers)[0]
    const wall = boxWallShape(lower, WALL)
    expect(wall.floors).toHaveLength(3)
    expect(wall.from).toBeCloseTo(tierBackEdge(lower), 9)
    expect(wall.to).toBeCloseTo(tierBackEdge(lower) + BOX_DEPTH, 9)
    wall.floors.forEach((band, k) => {
      expect(band.floor).toBeCloseTo(tierTopHeight(lower) + k * BOX_MIN_GAP, 9)
      expect(band.ceiling - band.floor).toBeCloseTo(BOX_CLEAR_HEIGHT, 9)
    })
    expect(wall.top).toBeCloseTo(tierTopHeight(lower) + 3 * BOX_MIN_GAP, 9)
  })

  it('is built only where no tier above is built at that side, and only on straight sides', () => {
    for (const [alone, expected] of [
      [true, true],
      [false, false],
    ] as const) {
      const spec = wallStadium(alone)
      const layout = resolvePlanLayout(spec)
      const lower = spec.tiers.find((t) => t.level === 0)!
      const east = lower.sections.find((s) => placementKey(s.placement) === 'east')!
      expect(isBoxWallActive(spec.tiers, lower, east, layout)).toBe(expected)
      const corner = { ...lower.sections.find((s) => s.placement.kind === 'corner')!, boxWall: WALL }
      expect(isBoxWallActive(spec.tiers, lower, corner, layout)).toBe(false)
    }
  })

  it('counts boxes on every floor, draws a clean mesh and leaves the seat count alone', () => {
    const spec = wallStadium()
    const layout = resolvePlanLayout(spec)
    const walls = stadiumBoxWalls(resolveTiers(spec.tiers), layout, spec.field)
    expect(walls).toHaveLength(1)
    const [placed] = walls
    const glassLength = polylineLength(sectionPlan(placed.placement, layout, spec.field).path(placed.wall.from + 0.1))
    expect(boxWallCount(placed.wall, placed.path)).toBe(3 * Math.floor(glassLength / BOX_WIDTH))
    const parts = buildBoxWallParts(placed.wall, placed.path)
    for (const mesh of [parts.room, parts.glass]) {
      expect(mesh.positions.length).toBeGreaterThan(0)
      expect([...mesh.positions].every(Number.isFinite)).toBe(true)
    }
    // Nothing higher than the roof slab, nothing below the ground, nothing in front of the wall's front.
    const ys = [...parts.room.positions].filter((_, i) => i % 3 === 1)
    expect(Math.max(...ys)).toBeCloseTo(placed.wall.top, 6)
    expect(Math.min(...ys)).toBeCloseTo(0, 6)
    // A wall has no seats: the same capacity as without it.
    const plain = { ...spec, tiers: spec.tiers.map((t) => ({ ...t, sections: t.sections.map(({ boxWall: _w, ...s }) => s) })) }
    expect(computeCapacity(spec)).toBe(computeCapacity(plain))
  })

  it('every style draws; a balcony gets its parapets', () => {
    const lower = resolveTiers(createLargeStadiumSpec().tiers)[0]
    const path = sectionPlan({ kind: 'side', side: 'east' }, resolvePlanLayout(createLargeStadiumSpec()), createLargeStadiumSpec().field).path
    for (const style of ['glass', 'balcony', 'recessed'] as const) {
      const parts = buildBoxWallParts(boxWallShape(lower, { floors: 2, style }), path)
      expect(parts.glass.positions.length).toBeGreaterThan(0)
      expect(parts.parapet.positions.length > 0).toBe(style === 'balcony')
    }
  })

  it('the file accepts 1 to 4 floors (REFERENCIAS.md, section 6)', () => {
    const base = createLargeStadiumSpec().tiers[0].sections[0]
    expect(sectionSchema.safeParse({ ...base, boxWall: { floors: 4, style: 'glass' } }).success).toBe(true)
    expect(sectionSchema.safeParse({ ...base, boxWall: { floors: 5, style: 'glass' } }).success).toBe(false)
    expect(sectionSchema.safeParse({ ...base, boxWall: { floors: 0, style: 'glass' } }).success).toBe(false)
  })
})
