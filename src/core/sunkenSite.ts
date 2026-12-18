// The sunken stadium (phase 32, step 3): the pitch stays at y = 0, the street is `depth` meters up.
// The ground around it is filled (owner's request, 2026-12-13, REFERENCIAS.md §6):
// - ground: earth at street level up to the outside wall (Berlin, Michigan);
// - hill: the same, plus a hill of earth against the wall (Quzhou);
// - lake: the lot is a pit with a retaining wall or a slope at its edge, water in it, and footbridges
//   at street level from the edge to the wall (the BIG proposal for Washington).
// The public walks in at street level, halfway up the stands, by a door in the middle of each side.
// Pure functions.

import { facadeDepth, STYLE_OFFSET } from './catalog/facadeDepth'
import { skinRuns } from './catalog/skinRun'
import { facadeSkin } from './facadeSkin'
import { type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { lotEdges } from './siteCut'
import { standsTop } from './site'
import { ENTRY_HEAD, HILL_RUN, LAKE_FREEBOARD, RETAINING_WALL, SITE_SIDES, type SiteSide, SLOPE_RUN, type SiteSize, sunkenFill } from './siteLimits'
import { stadiumFloorOutline } from './stadiumFloor'
import type { StadiumSpec } from './spec'

/** Footbridges (a look): as wide as a broad concourse gate, a slab under them. */
export const BRIDGE_WIDTH = 10
export const BRIDGE_DECK = 0.8
/** Railing on both sides of a footbridge: 1.10 m, REFERENCIAS.md §1 (Green Guide 11.4, not in front of seats). */
export const BRIDGE_RAILING = 1.1
/** The doorway where a footbridge meets the wall (a look). */
export const PORTAL = { width: 8, height: 3.5 }

type Sunken = NonNullable<SiteSize['sunken']>
type SunkenSite = SiteSize & { sunken: Sunken }

export function isSunken(site: SiteSize | undefined): site is SunkenSite {
  return site?.sunken !== undefined
}

export interface Footbridge {
  side: SiteSide
  /** Distance from the center of the field, along the axis of the side: the edge of the pit and the wall. */
  from: number
  to: number
  /** Street level. */
  y: number
}

const AXIS: Record<SiteSide, { along: 0 | 2; sign: 1 | -1 }> = {
  north: { along: 0, sign: 1 },
  south: { along: 0, sign: -1 },
  east: { along: 2, sign: 1 },
  west: { along: 2, sign: -1 },
}

type SunkSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'facade' | 'site'>
type Point = [number, number]

/** The outside wall in plan (the facade, when there is one), as the facade skin traces it. */
function wallRuns(spec: SunkSpec) {
  const offset = spec.facade ? STYLE_OFFSET + facadeDepth(spec.facade) : 0
  return skinRuns(facadeSkin(spec, offset))
}

/**
 * The outside wall (as wallRuns traces it) as straight pieces with the top and bottom of the skin there
 * (phase 36: the entrances need the height of the wall and whether it comes down to the ground).
 */
export function stadiumWallPieces(spec: SunkSpec): { a: Point; b: Point; top: number; bottom: number }[] {
  const offset = spec.facade ? STYLE_OFFSET + facadeDepth(spec.facade) : 0
  return facadeSkin(spec, offset).flatMap((section) =>
    section.points.slice(1).map((p, i) => ({
      a: [section.points[i][0], section.points[i][2]] as Point,
      b: [p[0], p[2]] as Point,
      top: section.top,
      bottom: section.bottom,
    })),
  )
}

/** Where the outside wall crosses the axis of each side (distance from the center), where it does. */
export function axisWalls(spec: SunkSpec): Partial<Record<SiteSide, number>> {
  const runs = wallRuns(spec)
  const out: Partial<Record<SiteSide, number>> = {}
  for (const side of SITE_SIDES) {
    const { along, sign } = AXIS[side]
    const across = along === 0 ? 2 : 0
    // Where the outline of the wall crosses the axis of the side (a straight side has points only at its ends).
    const hits: number[] = []
    for (const run of runs) {
      const pts = run.closed ? [...run.points, run.points[0]] : run.points
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]]
        if ((a[across] > 0) === (b[across] > 0) && a[across] !== 0) continue
        const t = a[across] === b[across] ? 0 : a[across] / (a[across] - b[across])
        const at = sign * (a[along] + t * (b[along] - a[along]))
        if (at > 0) hits.push(at)
      }
    }
    if (hits.length > 0) out[side] = Math.max(...hits)
  }
  return out
}

/**
 * Lake only: one footbridge in the middle of each side, on the axis through the center of the field,
 * from the edge of the lot to the outside wall. None where the wall is not there (no stand on that
 * axis) or already reaches the edge.
 */
export function footbridges(spec: SunkSpec): Footbridge[] {
  if (!isSunken(spec.site) || sunkenFill(spec.site) !== 'lake') return []
  const edges = lotEdges(spec.site)
  const walls = axisWalls(spec)
  const out: Footbridge[] = []
  for (const side of SITE_SIDES) {
    const wall = walls[side]
    if (wall === undefined || wall >= edges[side] - 1) continue
    out.push({ side, from: edges[side], to: wall, y: spec.site.sunken.depth })
  }
  return out
}

/** The doors at street level: in the middle of each side where the wall crosses its axis (inside the lot). */
export function streetDoors(spec: SunkSpec): { side: SiteSide; at: number; y: number }[] {
  if (!isSunken(spec.site)) return []
  const edges = lotEdges(spec.site)
  const walls = axisWalls(spec)
  return SITE_SIDES.flatMap((side) => {
    const wall = walls[side]
    return wall === undefined || wall > edges[side] ? [] : [{ side, at: wall, y: spec.site!.sunken!.depth }]
  })
}

/** Points of the outline at most this far apart (a look: smooth enough for the hill). */
const OUTLINE_STEP = 2

/**
 * The stadium in plan at street level: the outside wall (world [x, z], once around the field), cut
 * to the lot. Inside it the ground stays at the pitch; outside it, the fill. Without stands, the
 * stadium floor, and without that the field with its runoff.
 */
export function stadiumFootprint(spec: SunkSpec): Point[] {
  const points: Point[] = wallRuns(spec).flatMap((run) => run.points.map((p): Point => [p[0], p[2]]))
  let outline: Point[]
  if (points.length >= 3) {
    // Once around the field center, in order of angle (as the stadium floor does).
    points.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
    outline = points.filter((p, i) => {
      const prev = points[(i + points.length - 1) % points.length]
      return Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-6
    })
  } else {
    const hx = spec.field.length / 2 + spec.field.runoff
    const hz = spec.field.width / 2 + spec.field.runoff
    outline = stadiumFloorOutline(spec) ?? [[hx, hz], [-hx, hz], [-hx, -hz], [hx, -hz]]
  }
  if (spec.site) outline = clipToRect(outline, lotEdges(spec.site))
  return resample(outline, OUTLINE_STEP)
}

/** Sutherland-Hodgman: the polygon cut to the lot (north = +x, east = +z). */
function clipToRect(polygon: Point[], e: { north: number; south: number; east: number; west: number }): Point[] {
  const planes: [(p: Point) => number][] = [[(p) => e.north - p[0]], [(p) => p[0] + e.south], [(p) => e.east - p[1]], [(p) => p[1] + e.west]]
  let out = polygon
  for (const [inside] of planes) {
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const a = input[i]
      const b = input[(i + 1) % input.length]
      const [da, db] = [inside(a), inside(b)]
      if (da >= 0) out.push(a)
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db)
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
      }
    }
  }
  return out
}

/** Extra points so no edge is longer than `step`. */
function resample(polygon: Point[], step: number): Point[] {
  const out: Point[] = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

/** The hole in the ground at street level: the lot for a lake, the stadium for earth or a hill. */
export function streetHole(spec: SunkSpec): Point[] | null {
  if (!isSunken(spec.site)) return null
  if (sunkenFill(spec.site) === 'lake') {
    const e = lotEdges(spec.site)
    return [[e.north, e.east], [-e.south, e.east], [-e.south, -e.west], [e.north, -e.west]]
  }
  return stadiumFootprint(spec)
}

/** The water of the lake (height above the pitch), or null. */
export function lakeLevel(site: SiteSize | undefined): number | null {
  if (!isSunken(site) || sunkenFill(site) !== 'lake') return null
  return site.sunken.depth - Math.min(LAKE_FREEBOARD, site.sunken.depth / 2)
}

/** Outward direction at each point of a polygon around the field center. */
function outward(polygon: Point[]): Point[] {
  return polygon.map((p, i) => {
    const prev = polygon[(i + polygon.length - 1) % polygon.length]
    const next = polygon[(i + 1) % polygon.length]
    let n: Point = [next[1] - prev[1], -(next[0] - prev[0])]
    const size = Math.hypot(n[0], n[1]) || 1
    n = [n[0] / size, n[1] / size]
    return n[0] * p[0] + n[1] * p[1] < 0 ? [-n[0], -n[1]] : n
  })
}

/** How far from p, going in direction n, until the edge of the lot. */
function toLotEdge(p: Point, n: Point, e: { north: number; south: number; east: number; west: number }): number {
  const tx = n[0] > 1e-9 ? (e.north - p[0]) / n[0] : n[0] < -1e-9 ? (-e.south - p[0]) / n[0] : Infinity
  const tz = n[1] > 1e-9 ? (e.east - p[1]) / n[1] : n[1] < -1e-9 ? (-e.west - p[1]) / n[1] : Infinity
  return Math.max(0, Math.min(tx, tz))
}

/**
 * The hill against the wall (fill 'hill'): its height above the street at each point of the
 * footprint. It goes up to ENTRY_HEAD below the top of the stands, lower where the lot has no room
 * for its slope (HILL_RUN), and opens to the street in the middle of each side, where the doors are.
 */
export function hillHeights(spec: SunkSpec, footprint: Point[]): number[] {
  if (!isSunken(spec.site) || sunkenFill(spec.site) !== 'hill') return footprint.map(() => 0)
  const target = Math.max(0, standsTop(spec) - ENTRY_HEAD - spec.site.sunken.depth)
  const e = lotEdges(spec.site)
  const normals = outward(footprint)
  const cut = BRIDGE_WIDTH / 2
  return footprint.map((p, i) => {
    const room = toLotEdge(p, normals[i], e) / HILL_RUN
    // The cut to the doors: as wide as a footbridge, its sides at the slope of the hill.
    const door = Math.max(0, Math.min(Math.abs(p[0]), Math.abs(p[1])) - cut) / HILL_RUN
    return Math.min(target, room, door)
  })
}

/**
 * What the fill needs as faces, besides the flat ground at street level:
 * - a retaining wall all around the stadium, from the pitch to the street (or to the top of the hill),
 *   facing the stadium: hidden behind the stands, it shows at open corners;
 * - the hill (fill 'hill'), from the wall down to the street.
 */
export function fillFaces(spec: SunkSpec): { wall: MeshData; hill: MeshData | null } | null {
  if (!isSunken(spec.site)) return null
  const depth = spec.site.sunken.depth
  const footprint = stadiumFootprint(spec)
  const heights = hillHeights(spec, footprint)
  const normals = outward(footprint)
  const wall = new TriangleBuilder()
  const hill = new TriangleBuilder()
  const n = footprint.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const [a, b] = [footprint[i], footprint[j]]
    const [ha, hb] = [depth + heights[i], depth + heights[j]]
    // Facing the stadium (inward).
    const edge: Point = [b[0] - a[0], b[1] - a[1]]
    let inward: Vec3 = [-edge[1], 0, edge[0]]
    const size = Math.hypot(inward[0], inward[2]) || 1
    inward = [inward[0] / size, 0, inward[2] / size]
    if (inward[0] * a[0] + inward[2] * a[1] > 0) inward = [-inward[0], 0, -inward[2]]
    wall.quad([a[0], ha, a[1]], [b[0], hb, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]], inward)
    if (heights[i] <= 0 && heights[j] <= 0) continue
    const foot = (p: Point, k: number, h: number): Vec3 => [p[0] + normals[k][0] * h * HILL_RUN, depth, p[1] + normals[k][1] * h * HILL_RUN]
    const ta: Vec3 = [a[0], ha, a[1]]
    const tb: Vec3 = [b[0], hb, b[1]]
    const fa = foot(a, i, heights[i])
    const fb = foot(b, j, heights[j])
    hill.quad(ta, tb, fb, fa, upward(ta, tb, fa))
  }
  return { wall: wall.build(), hill: hill.positions.length > 0 ? hill.build() : null }
}

/** The normal of the face a-b-...-c that points up. */
function upward(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  let nn: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const size = Math.hypot(nn[0], nn[1], nn[2]) || 1
  nn = [nn[0] / size, nn[1] / size, nn[2] / size]
  return nn[1] < 0 ? [-nn[0], -nn[1], -nn[2]] : nn
}

/**
 * The edge of the pit (lake only) as faces: a slope (grass, from the lot line at street level down to the
 * bottom, SLOPE_RUN across per meter down) or a retaining wall (concrete, RETAINING_WALL thick,
 * inside the lot, with its top).
 */
export function pitEdge(site: SiteSize): MeshData | null {
  if (!isSunken(site) || sunkenFill(site) !== 'lake') return null
  const { depth, edge } = site.sunken
  const e = lotEdges(site)
  const run = edge === 'slope' ? depth * SLOPE_RUN : RETAINING_WALL
  // Corners of the lot (top) and of the bottom of the pit, going round: ne, se, sw, nw (x north, z east).
  const ring = (inset: number, y: number): Vec3[] => [
    [e.north - inset, y, e.east - inset],
    [-e.south + inset, y, e.east - inset],
    [-e.south + inset, y, -e.west + inset],
    [e.north - inset, y, -e.west + inset],
  ]
  const out = new TriangleBuilder()
  const top = ring(0, depth)
  const inner = ring(run, depth)
  const bottom = ring(run, 0)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    if (edge === 'slope') {
      // Facing up and into the pit.
      const a = top[i], b = top[j], c = bottom[j], d = bottom[i]
      out.quad(a, b, c, d, slopeNormal(a, b, d))
    } else {
      // The face of the wall toward the pit, and its top.
      const a = inner[i], b = inner[j], c = bottom[j], d = bottom[i]
      out.quad(a, b, c, d, slopeNormal(a, b, d))
      out.quad(top[i], top[j], inner[j], inner[i], [0, 1, 0])
    }
  }
  return out.build()
}

/** The normal of the face a-b-...-d that points into the pit (toward the center) or up. */
function slopeNormal(a: Vec3, b: Vec3, d: Vec3): Vec3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
  let n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const size = Math.hypot(n[0], n[1], n[2]) || 1
  n = [n[0] / size, n[1] / size, n[2] / size]
  // Into the pit: toward the middle of the face, from the outside.
  const middle = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2]
  if (n[0] * middle[0] + n[2] * middle[1] > 0) n = [-n[0], -n[1], -n[2]]
  return n
}
