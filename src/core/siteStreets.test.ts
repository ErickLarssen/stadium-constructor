import { describe, expect, it } from 'vitest'
import { lotEdges } from './siteCut'
import { SIDEWALK_WIDTH, type SiteSize, STREET_REACH, STREET_ROAD_WIDTH } from './siteLimits'
import { type PlanRect, streetPieces, STREET_PAST_CROSSING } from './siteStreets'

const SITE: SiteSize = { length: 300, width: 240, offsetX: 10, offsetZ: -5, streets: ['north', 'south', 'east', 'west'] }

/** Area two rectangles share. */
function overlap(a: PlanRect, b: PlanRect): number {
  const dx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
  const dz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0)
  return dx > 1e-6 && dz > 1e-6 ? dx * dz : 0
}

describe('streets that cross at the corners of the lot', () => {
  const pieces = streetPieces(SITE)
  const e = lotEdges(SITE)

  it('keeps the sidewalks off the roads, and the roads off each other', () => {
    for (const walk of pieces.walks) for (const road of pieces.roads) expect(overlap(walk, road)).toBe(0)
    for (const walk of pieces.walks) for (const other of pieces.walks) if (walk !== other) expect(overlap(walk, other)).toBe(0)
    for (const road of pieces.roads) for (const other of pieces.roads) if (road !== other) expect(overlap(road, other)).toBe(0)
  })

  it('paves the whole crossing, so a car can turn the corner', () => {
    // The crossing at the north-east corner: both roads meet there.
    const square: PlanRect = { x0: e.north + SIDEWALK_WIDTH, x1: e.north + SIDEWALK_WIDTH + STREET_ROAD_WIDTH, z0: e.east + SIDEWALK_WIDTH, z1: e.east + SIDEWALK_WIDTH + STREET_ROAD_WIDTH }
    const paved = pieces.roads.reduce((sum, road) => sum + overlap(road, square), 0)
    expect(paved).toBeCloseTo(STREET_ROAD_WIDTH * STREET_ROAD_WIDTH, 6)
    // The east road goes on past the north street.
    expect(pieces.roads.some((road) => road.x1 >= e.north + STREET_REACH + STREET_PAST_CROSSING - 1e-6 && road.z0 >= e.east)).toBe(true)
  })

  it('stops the dashes before the crossing and marks zebra crossings beside it', () => {
    const square: PlanRect = { x0: e.north + SIDEWALK_WIDTH, x1: e.north + SIDEWALK_WIDTH + STREET_ROAD_WIDTH, z0: e.east + SIDEWALK_WIDTH, z1: e.east + SIDEWALK_WIDTH + STREET_ROAD_WIDTH }
    for (const mark of pieces.marks) expect(overlap(mark, square)).toBe(0)
    const stripes = pieces.marks.filter((m) => m.x1 - m.x0 === 0.5 || m.z1 - m.z0 === 0.5)
    // 4 corners × 2 roads × 2 sides × 14 stripes.
    expect(stripes.length).toBe(4 * 2 * 2 * STREET_ROAD_WIDTH)
    for (const mark of pieces.marks) expect(pieces.roads.some((road) => overlap(road, mark) > 0)).toBe(true)
  })

  it('keeps a single street as before: past the corners as far as it is wide, without crossings', () => {
    const one = streetPieces({ ...SITE, streets: ['east'] })
    expect(one.roads).toHaveLength(1)
    expect(one.walks).toHaveLength(2)
    expect(one.roads[0].x1 - one.roads[0].x0).toBeCloseTo(SITE.length + 2 * STREET_REACH, 6)
    expect(one.marks.every((m) => m.z1 - m.z0 < 0.2)).toBe(true)
    expect(streetPieces({ ...SITE, streets: undefined })).toEqual({ walks: [], roads: [], marks: [] })
  })
})
