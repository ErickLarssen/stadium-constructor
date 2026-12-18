// Public transport at the stadium (phase 33, step 5): a bus stop and a metro entrance, on the main
// (west) side, outside the outer perimeter (REFERENCIAS.md §4: the public comes in through the fence).
// - The bus stop: on the sidewalk of a street of the lot (west first, then north, south, east), or
//   beside the west road of the surroundings; a shelter at the back of the sidewalk, the boarding
//   band in front of it (REFERENCIAS.md §4, WRI Brasil) and a stop marked on the road (CET-SP).
//   Without a street, none.
// - The metro entrance: past the fence (or the lot and its west street), a stairway going down
//   with a low wall around it and a canopy over it.
// Pure functions: no React, no three.js.

import { fenceLine } from './perimeter'
import { lotEdges } from './siteCut'
import { CURB_WIDTH } from './siteStreets'
import { STREET_REACH, type SiteSide } from './siteLimits'
import type { StadiumSpec } from './spec'
import { buildSurroundingElements, ROAD_WIDTH } from './surroundingElements'

type Point = [number, number]

/** The shelter band and the boarding band of a stop: 1.2 m each, REFERENCIAS.md §4 (WRI Brasil, mín. 2,40 m). */
export const STOP_BANDS = { shelter: 1.2, boarding: 1.2 }
/** The stop marked on the road: 2.7 m from the curb (CET-SP) and 36 m long (WRI Brasil, a 12 m bus), REFERENCIAS.md §4. */
export const STOP_MARK = { width: 2.7, length: 36 }
/** A city bus at the stop: 12 m (WRI Brasil's "padron", REFERENCIAS.md §4), 2.6 m wide (CONTRAN 882), 3.2 m high (a look). */
export const CITY_BUS = { length: 12, width: 2.6, height: 3.2 }
/** The shelter: 9 m long (three 3 m modules) and 2.6 m high (a look). */
export const SHELTER = { length: 9, height: 2.6 }
/** How far from the middle of the side the stop and the metro stand, one each way (a look: near the main gate, not in front of it). */
export const TRANSPORT_OFFSET = 25
/** The metro entrance: the stairway opening, its low wall, the canopy, and the room left past the fence (a look). */
export const METRO = { opening: 3.5, length: 8, wall: 0.25, wallHeight: 1.1, canopy: 3.2, gap: 4 }

/**
 * A place in its own frame: the middle (x, z), the direction along the curb (`along`, radians) and
 * the unit pointing toward the road (`toRoad`). For the metro, `toRoad` points away from the stadium.
 */
export interface Placed {
  x: number
  z: number
  along: number
  toRoad: Point
}

export interface Transport {
  stop: Placed | null
  /** Why there is no stop. */
  stopMissing: 'street' | null
  metro: Placed
}

type TransportSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'facade' | 'site' | 'surroundings' | 'exits' | 'towers' | 'operation'>

/** Unit outward from the stadium on each side of the lot. */
const OUT: Record<SiteSide, Point> = { north: [1, 0], south: [-1, 0], east: [0, 1], west: [0, -1] }
const STREET_ORDER: SiteSide[] = ['west', 'north', 'south', 'east']

/** The bus stop and the metro entrance (null without spec.operation.transport). */
export function transport(spec: TransportSpec): Transport | null {
  if (!spec.operation?.transport) return null
  let stop: Placed | null = null
  const streets = new Set(spec.site?.streets ?? [])
  const side = STREET_ORDER.find((s) => streets.has(s))
  if (spec.site && side) {
    // On the lot's sidewalk: its middle is the middle of the shelter and boarding bands.
    const e = lotEdges(spec.site)
    const [ux, uz] = OUT[side]
    const edge = side === 'north' ? e.north : side === 'south' ? e.south : side === 'east' ? e.east : e.west
    const middle = edge + CURB_WIDTH + (STOP_BANDS.shelter + STOP_BANDS.boarding) / 2
    const alongX = ux === 0
    const center = alongX ? (e.north - e.south) / 2 : (e.east - e.west) / 2
    const shift = center + TRANSPORT_OFFSET
    stop = { x: alongX ? shift : ux * middle, z: alongX ? uz * middle : shift, along: alongX ? 0 : Math.PI / 2, toRoad: [ux, uz] }
  } else if (spec.surroundings?.elements?.includes('streets')) {
    // Beside the west road of the surroundings (along z, x in ±ROAD_WIDTH/2), on its +x side, between two of its trees.
    const road = buildSurroundingElements(spec).roads.find((r) => r.x1 - r.x0 < r.z1 - r.z0 && r.z1 < 0)
    if (road) {
      // Its trees stand every 16 m from 10 m past its far end: halfway between two, the nearest the plaza.
      const z = road.z0 + 18 + 16 * Math.floor((road.z1 - SHELTER.length - road.z0 - 18) / 16)
      stop = { x: ROAD_WIDTH / 2 + (STOP_BANDS.shelter + STOP_BANDS.boarding) / 2, z, along: Math.PI / 2, toRoad: [-1, 0] }
    }
  }
  // The metro: on the other side of the middle of the west, past the fence line (and the lot's west street).
  const x = -TRANSPORT_OFFSET
  const fence = fenceLine(spec)
  let reach = Math.max(...crossings(fence, x).map((z) => -z))
  if (spec.site) reach = Math.max(reach, lotEdges(spec.site).west + (streets.has('west') ? STREET_REACH : 0))
  const depth = METRO.opening + 2 * METRO.wall
  const metro: Placed = { x, z: -(reach + METRO.gap + depth / 2), along: 0, toRoad: [0, -1] }
  return { stop, stopMissing: stop ? null : 'street', metro }
}

/** Every z where the line x = const crosses the closed line. */
function crossings(polygon: readonly Point[], x: number): number[] {
  const out: number[] = []
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i]
    const [bx, bz] = polygon[(i + 1) % polygon.length]
    if ((ax - x) * (bx - x) > 0 || ax === bx) continue
    out.push(az + ((x - ax) / (bx - ax)) * (bz - az))
  }
  return out.length > 0 ? out : [0]
}

/** Unit-box matrices, as in perimeter.ts: a box `w` along θ, `h` up, `d` across, centered at (x, y, z). */
function writeBox(out: number[], theta: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const [c, s] = [Math.cos(theta), Math.sin(theta)]
  out.push(c * w, 0, s * w, 0, 0, h, 0, 0, -s * d, 0, c * d, 0, x, y, z, 1)
}

export interface TransportBoxes {
  /** Glass panels of the shelter. */
  glass: Float32Array
  /** Roofs (shelter, metro canopy) and the low walls. */
  concrete: Float32Array
  /** Posts, benches, the dark stairway opening. */
  dark: Float32Array
  /** The yellow stop marking. */
  marks: Float32Array
  /** The city bus body and the metro sign. */
  bus: Float32Array
  sign: Float32Array
}

const MARK_LINE = 0.2
const POST = 0.12

/** A point `a` along and `b` toward the road from a placed thing. */
function at(p: Placed, a: number, b: number): Point {
  return [p.x + Math.cos(p.along) * a + p.toRoad[0] * b, p.z + Math.sin(p.along) * a + p.toRoad[1] * b]
}

/**
 * The city bus at the stop (phase 37): its middle, 2 m into the marked stop and in the middle of its
 * width, and the way its front points, chosen so its doors (right side) face the curb.
 */
export function cityBusPlace(t: Transport | null): { x: number; z: number; angle: number } | null {
  const stop = t?.stop
  if (!stop) return null
  const curb = (STOP_BANDS.shelter + STOP_BANDS.boarding) / 2
  const [x, z] = at(stop, -STOP_MARK.length / 2 + 2 + CITY_BUS.length / 2, curb + STOP_MARK.width / 2)
  // The right side of a front pointing at angle a is (-sin a, cos a); it must point away from the road.
  const right = (a: number) => -Math.sin(a) * stop.toRoad[0] + Math.cos(a) * stop.toRoad[1]
  return { x, z, angle: right(stop.along) < 0 ? stop.along : stop.along + Math.PI }
}

export function transportBoxes(t: Transport | null): TransportBoxes {
  const glass: number[] = []
  const concrete: number[] = []
  const dark: number[] = []
  const marks: number[] = []
  const bus: number[] = []
  const sign: number[] = []
  const stop = t?.stop
  if (stop) {
    const across = stop.along + Math.PI / 2
    // The shelter: back panel at the back of its band, a roof over the band, posts, a bench.
    const back = -(STOP_BANDS.shelter + STOP_BANDS.boarding) / 2 + 0.1
    const [bx, bz] = at(stop, 0, back)
    writeBox(glass, stop.along, bx, SHELTER.height / 2, bz, SHELTER.length, SHELTER.height - 0.2, 0.05)
    const [rx, rz] = at(stop, 0, back + STOP_BANDS.shelter / 2)
    writeBox(concrete, stop.along, rx, SHELTER.height, rz, SHELTER.length + 0.4, 0.15, STOP_BANDS.shelter + 0.4)
    for (const a of [-SHELTER.length / 2, 0, SHELTER.length / 2]) {
      const [px, pz] = at(stop, a, back)
      writeBox(dark, stop.along, px, SHELTER.height / 2, pz, POST, SHELTER.height, POST)
    }
    const [sx, sz] = at(stop, 0, back + 0.4)
    writeBox(dark, stop.along, sx, 0.45, sz, SHELTER.length - 2, 0.08, 0.45)
    // The stop on the road: a yellow outline 2.7 m from the curb, the bus inside it.
    const curb = (STOP_BANDS.shelter + STOP_BANDS.boarding) / 2
    for (const b of [curb + MARK_LINE / 2, curb + STOP_MARK.width - MARK_LINE / 2]) {
      const [mx, mz] = at(stop, 0, b)
      writeBox(marks, stop.along, mx, 0.04, mz, STOP_MARK.length, 0.01, MARK_LINE)
    }
    for (const a of [-STOP_MARK.length / 2, STOP_MARK.length / 2]) {
      const [mx, mz] = at(stop, a, curb + STOP_MARK.width / 2)
      writeBox(marks, across, mx, 0.04, mz, STOP_MARK.width, 0.01, MARK_LINE)
    }
    const [cx, cz] = at(stop, -STOP_MARK.length / 2 + 2 + CITY_BUS.length / 2, curb + STOP_MARK.width / 2)
    writeBox(bus, stop.along, cx, 0.35 + (CITY_BUS.height - 0.35) / 2, cz, CITY_BUS.length, CITY_BUS.height - 0.35, CITY_BUS.width)
    writeBox(glass, stop.along, cx, CITY_BUS.height - 1, cz, CITY_BUS.length - 0.8, 1, CITY_BUS.width + 0.04)
    writeBox(dark, stop.along, cx, 0.2, cz, CITY_BUS.length - 1.5, 0.4, CITY_BUS.width - 0.2)
  }
  const metro = t?.metro
  if (metro) {
    // The opening (dark), a low wall on three sides (open toward the stadium), a canopy, a sign post.
    const depth = METRO.opening + 2 * METRO.wall
    writeBox(dark, metro.along, metro.x, 0.03, metro.z, METRO.length, 0.02, METRO.opening)
    const [fx, fz] = at(metro, 0, depth / 2 - METRO.wall / 2)
    writeBox(concrete, metro.along, fx, METRO.wallHeight / 2, fz, METRO.length + 2 * METRO.wall, METRO.wallHeight, METRO.wall)
    for (const a of [-1, 1]) {
      const [wx, wz] = at(metro, (a * (METRO.length + METRO.wall)) / 2, 0)
      writeBox(concrete, metro.along + Math.PI / 2, wx, METRO.wallHeight / 2, wz, depth, METRO.wallHeight, METRO.wall)
    }
    writeBox(glass, metro.along, metro.x, METRO.canopy, metro.z, METRO.length + 2, 0.12, depth + 2)
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        const [px, pz] = at(metro, (a * (METRO.length + 1.6)) / 2, (b * (depth + 1.6)) / 2)
        writeBox(dark, metro.along, px, METRO.canopy / 2, pz, POST, METRO.canopy, POST)
      }
    }
    const [tx, tz] = at(metro, -(METRO.length / 2 + 2.5), -depth / 2)
    writeBox(dark, metro.along, tx, 2, tz, 0.15, 4, 0.15)
    writeBox(sign, metro.along, tx, 4.4, tz, 1, 1, 0.2)
  }
  return {
    glass: new Float32Array(glass),
    concrete: new Float32Array(concrete),
    dark: new Float32Array(dark),
    marks: new Float32Array(marks),
    bus: new Float32Array(bus),
    sign: new Float32Array(sign),
  }
}
