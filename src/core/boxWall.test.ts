import { describe, expect, it } from 'vitest'
import { BOX_WIDTH } from './boxGeometry'
import { boxWallCount, boxWallShape, buildBoxWallParts, isBoxWallActive, stadiumBoxWalls } from './boxWall'
import { computeCapacity } from './capacity'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { placementKey, sectionSchema, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { BOX_CLEAR_HEIGHT, BOX_DEPTH, BOX_MIN_GAP, resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'
import { polylineLength } from './meshBuilder'
import { buildSectionRoofParts, stadiumRoofSpans } from './roofGeometry'
import { facadeSkin } from './facadeSkin'
import { lightBarPath } from './floodlights'
import { stadiumTop } from './structureTowers'
import { stadiumBounds } from './cameraFraming'
import { applyTransform, sectionTransform } from './standGeometry'
import { placementBoxWall } from './boxWall'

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

  describe('around the wall', () => {
    const EAST = { kind: 'side', side: 'east' } as const
    const setup = () => {
      const base = wallStadium()
      const spec = { ...base, roof: { ...base.roof, coverage: 'full' as const } }
      const layout = resolvePlanLayout(spec)
      const wall = placementBoxWall(resolveTiers(spec.tiers), EAST, layout)!
      return { spec, layout, wall }
    }

    it('the roof starts on top of the wall and the skin wraps it', () => {
      const { spec, layout, wall } = setup()
      expect(wall).toBeDefined()
      const span = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout).find((s) => placementKey(s.placement) === 'east')!.span
      expect(span.dBack).toBeCloseTo(wall.to, 9)
      expect(span.standTop).toBeCloseTo(wall.top, 9)
      const parts = buildSectionRoofParts(EAST, span, spec.field, layout, 'flat')
      expect([...parts.slab.positions].every(Number.isFinite)).toBe(true)
      const skin = facadeSkin(spec, 1).find((s) => placementKey(s.placement) === 'east')!
      expect(skin.top).toBeGreaterThanOrEqual(wall.top)
    })

    it('the light bar goes on its roof; the stadium top and bounds count it', () => {
      const { spec, wall } = setup()
      const bar = lightBarPath(spec, 'east')!
      for (const [, y] of bar) expect(y).toBeGreaterThan(wall.top)
      const tall = { ...spec, roof: { ...spec.roof, coverage: 'none' as const } }
      tall.tiers = tall.tiers.map((t) => ({ ...t, sections: t.sections.map((s) => (s.boxWall ? { ...s, boxWall: { floors: 4, style: 'glass' as const } } : s)) }))
      const tallWall = placementBoxWall(resolveTiers(tall.tiers), EAST, resolvePlanLayout(tall))!
      expect(stadiumTop(tall)).toBeGreaterThanOrEqual(tallWall.top)
      expect(stadiumBounds(tall).height).toBeGreaterThanOrEqual(tallWall.top)
    })

    it.each(['rounded', 'square', 'oval'] as const)('its ends are on the line where the side meets its corners (%s)', (shape) => {
      const base = wallStadium()
      const spec = { ...base, layout: { ...base.layout, shape } }
      const layout = resolvePlanLayout(spec)
      const wall = placementBoxWall(resolveTiers(spec.tiers), EAST, layout)!
      const world = (placement: Parameters<typeof sectionTransform>[0], p: [number, number]) => applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])
      for (const corner of ['ne', 'se'] as const) {
        const placement = { kind: 'corner', corner } as const
        for (const d of [wall.from, wall.to]) {
          const side = sectionPlan(EAST, layout, spec.field).path(d)
          const ends = [side[0], side[side.length - 1]].map((p) => world(EAST, p))
          const near = sectionPlan(placement, layout, spec.field).path(d)
          const cornerEnds = [near[0], near[near.length - 1]].map((p) => world(placement, p))
          const gap = Math.min(...ends.flatMap(([x, , z]) => cornerEnds.map(([cx, , cz]) => Math.hypot(cx - x, cz - z))))
          expect(gap).toBeLessThan(0.01)
        }
      }
    })
  })
})
