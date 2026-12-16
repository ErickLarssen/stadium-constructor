// The streets past the sides of the lot (phase 32, step 2), as flat rectangles in plan (world x, z).
// Where two streets meet at a corner of the lot they cross (owner's request, 2026-12-15): the road
// of the north/south street runs through the crossing, the east/west road stops at it; every
// sidewalk stops where a road crosses it; the dashed middle line stops before the crossing, and a
// zebra crossing marks each road on both sides of it. Pure functions: no React, no three.js.

import { lotEdges } from './siteCut'
import { SIDEWALK_WIDTH, type SiteSide, type SiteSize, STREET_REACH, STREET_ROAD_WIDTH } from './siteLimits'

/** The curb of the lot, inside the first sidewalk (a look). */
export const CURB_WIDTH = 0.6
/** Past a crossing the street goes on this much more, so it reads as part of the city (a look). */
export const STREET_PAST_CROSSING = 30
/** Dashes of the middle line and stripes of the zebra crossings (a look). */
export const DASH = { length: 3, gap: 6, width: 0.15 }
export const ZEBRA = { length: 3, stripe: 0.5, step: 1, gap: 1 }

export interface PlanRect {
  x0: number
  x1: number
  z0: number
  z1: number
}

export interface StreetPieces {
  walks: PlanRect[]
  roads: PlanRect[]
  /** Painted marks on the roads: the dashes and the zebra stripes. */
  marks: PlanRect[]
}

type Range = [number, number]
const SIDEWALK: Range = [CURB_WIDTH, SIDEWALK_WIDTH]
const ROAD: Range = [SIDEWALK_WIDTH, SIDEWALK_WIDTH + STREET_ROAD_WIDTH]
const FAR_WALK: Range = [SIDEWALK_WIDTH + STREET_ROAD_WIDTH, STREET_REACH]
const WHOLE: Range = [CURB_WIDTH, STREET_REACH]

/** North and south streets run through the crossings; east and west stop at them. */
const THROUGH = (side: SiteSide) => side === 'north' || side === 'south'

/** The two ends of a street: the corner coordinate (along it) and the street that may cross there. */
function streetEnds(side: SiteSide, e: ReturnType<typeof lotEdges>): { cross: SiteSide; at: number; dir: -1 | 1 }[] {
  return THROUGH(side)
    ? [
        { cross: 'west', at: -e.west, dir: -1 },
        { cross: 'east', at: e.east, dir: 1 },
      ]
    : [
        { cross: 'south', at: -e.south, dir: -1 },
        { cross: 'north', at: e.north, dir: 1 },
      ]
}

/** A band of a street (meters out from the lot line) as an absolute range across it. */
function across(side: SiteSide, band: Range, e: ReturnType<typeof lotEdges>): Range {
  switch (side) {
    case 'north':
      return [e.north + band[0], e.north + band[1]]
    case 'south':
      return [-e.south - band[1], -e.south - band[0]]
    case 'east':
      return [e.east + band[0], e.east + band[1]]
    case 'west':
      return [-e.west - band[1], -e.west - band[0]]
  }
}

/** [lo, hi] without the cut ranges. */
function subtract(range: Range, cuts: readonly Range[]): Range[] {
  let parts: Range[] = [range]
  for (const [c0, c1] of cuts) {
    parts = parts.flatMap(([a, b]): Range[] => {
      if (c1 <= a || c0 >= b) return [[a, b]]
      return ([[a, Math.min(b, c0)], [Math.max(a, c1), b]] as Range[]).filter(([p, q]) => q - p > 1e-6)
    })
  }
  return parts
}

function rect(side: SiteSide, acrossRange: Range, along: Range): PlanRect {
  return THROUGH(side)
    ? { x0: acrossRange[0], x1: acrossRange[1], z0: along[0], z1: along[1] }
    : { x0: along[0], x1: along[1], z0: acrossRange[0], z1: acrossRange[1] }
}

/** Every piece of the streets of a lot (none without streets). */
export function streetPieces(site: SiteSize): StreetPieces {
  const out: StreetPieces = { walks: [], roads: [], marks: [] }
  const streets = new Set(site.streets ?? [])
  const e = lotEdges(site)
  for (const side of streets) {
    const ends = streetEnds(side, e)
    const crossing = ends.filter((end) => streets.has(end.cross))
    const reach = (end: (typeof ends)[number]) => end.at + end.dir * (STREET_REACH + (streets.has(end.cross) ? STREET_PAST_CROSSING : 0))
    const along: Range = [reach(ends[0]), reach(ends[1])]
    // Where the cross streets are, along this one.
    const crossRoads = crossing.map((end) => across(end.cross, ROAD, e))
    const walkCuts = THROUGH(side) ? crossRoads : crossing.map((end) => across(end.cross, WHOLE, e))
    const roadCuts = THROUGH(side) ? [] : crossRoads
    for (const band of [SIDEWALK, FAR_WALK]) {
      for (const part of subtract(along, walkCuts)) out.walks.push(rect(side, across(side, band, e), part))
    }
    for (const part of subtract(along, roadCuts)) out.roads.push(rect(side, across(side, ROAD, e), part))
    // Zebra crossings on both sides of each crossing, and no dashes from one to the other.
    const road = across(side, ROAD, e)
    const markFree: Range[] = []
    for (const [c0, c1] of crossRoads) {
      const zebras: Range[] = [
        [c0 - ZEBRA.gap - ZEBRA.length, c0 - ZEBRA.gap],
        [c1 + ZEBRA.gap, c1 + ZEBRA.gap + ZEBRA.length],
      ]
      for (const zebra of zebras) {
        for (let s = road[0] + ZEBRA.step / 2; s + ZEBRA.stripe / 2 <= road[1]; s += ZEBRA.step) {
          out.marks.push(rect(side, [s - ZEBRA.stripe / 2, s + ZEBRA.stripe / 2], zebra))
        }
      }
      markFree.push([zebras[0][0] - DASH.gap / 2, zebras[1][1] + DASH.gap / 2])
    }
    const middle = (road[0] + road[1]) / 2
    for (const [a, b] of subtract(along, markFree)) {
      for (let s = a + DASH.gap / 2; s + DASH.length <= b; s += DASH.length + DASH.gap) {
        out.marks.push(rect(side, [middle - DASH.width / 2, middle + DASH.width / 2], [s, s + DASH.length]))
      }
    }
  }
  return out
}
