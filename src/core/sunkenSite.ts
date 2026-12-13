// The sunken stadium (phase 32, step 3): the pitch stays at y = 0, the street is `depth` meters up.
// The lot is the pit: at its edge a retaining wall or a slope of earth, and at the middle of each side
// a footbridge at street level, from the edge of the pit to the outside wall, where the public walks
// in halfway up the stands. Pure functions.

import { facadeDepth, STYLE_OFFSET } from './catalog/facadeDepth'
import { skinRuns } from './catalog/skinRun'
import { facadeSkin } from './facadeSkin'
import { type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { lotEdges } from './siteCut'
import { RETAINING_WALL, SITE_SIDES, type SiteSide, SLOPE_RUN, type SiteSize } from './siteLimits'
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

/**
 * One footbridge in the middle of each side, on the axis through the center of the field: from the
 * edge of the lot to the outside wall (the facade, when there is one). None where the wall is not
 * there (no stand on that axis) or already reaches the edge.
 */
export function footbridges(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'facade' | 'site'>): Footbridge[] {
  if (!isSunken(spec.site)) return []
  const edges = lotEdges(spec.site)
  const offset = spec.facade ? STYLE_OFFSET + facadeDepth(spec.facade) : 0
  const runs = skinRuns(facadeSkin(spec, offset))
  const out: Footbridge[] = []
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
    if (hits.length === 0) continue
    const wall = Math.max(...hits)
    if (wall >= edges[side] - 1) continue
    out.push({ side, from: edges[side], to: wall, y: spec.site.sunken.depth })
  }
  return out
}

/**
 * The edge of the pit as faces: a slope (grass, from the lot line at street level down to the
 * bottom, SLOPE_RUN across per meter down) or a retaining wall (concrete, RETAINING_WALL thick,
 * inside the lot, with its top).
 */
export function pitEdge(site: SiteSize): MeshData | null {
  if (!isSunken(site)) return null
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
