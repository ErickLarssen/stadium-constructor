// The shape of the roof (phase 30, step 1): 12 points around the stadium, each with three numbers,
// in meters, measured from the roof the stadium would have without them (all zeros = that roof):
//   inner  = how much farther the front edge reaches toward the field (negative = it pulls back)
//   outer  = how far the eaves stand out past the back wall
//   height = how much higher the roof is there (the back wall grows with it)
// Pure functions: no React, no three.js.
//
//   seen from above: point i is on the ray at 30° × i          seen from the side
//   (0 = middle of the north end, growing toward the east)          inner ←──════════──→ outer
//                  9 (west)                                                 ╱  roof  ║
//             10        8                                                  field    ║ back wall
//          11              7
//         0 (north)         6 (south)
//          1               5
//             2         4
//                  3 (east)
//
// Every point moves only along its own ray or straight up. So the edge can never cross itself: the
// roof is "warped", each of its points sliding along the ray from the center of the field that goes
// through it. The front edge slides `inner` meters, the back wall not at all, the rest in between, and
// the slope of the roof does not change. What hangs from the roof (lamps, screens) goes through the
// same warp, so it always follows.

import { cross, type PlanPath, type PlanPoint, polylineLength, type MeshData, pointAtFraction, TriangleBuilder, type Vec3 } from './meshBuilder'
import { roofLook } from './catalog/roofs'
import { mirrorPartners, type FreeMirror } from './freePlan'
import type { RoofSpan } from './roofGeometry'
import { type PlanLayout, resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { Roof, RoofPoints, SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'

/** Points around the roof: the same 12 places as the free plan (phase 28). */
export const ROOF_POINT_COUNT = 12

export type RoofPointKind = 'inner' | 'outer' | 'height'

/**
 * Range of each kind of point (meters). Limits of the control, not rules: how far a roof can really
 * reach (REFERENCIAS.md §5, "Sistemas estruturais e tamanhos reais") is checked in step 2.
 */
export const ROOF_POINT_RANGES: Record<RoofPointKind, { min: number; max: number; step: number }> = {
  inner: { min: -40, max: 60, step: 0.5 },
  outer: { min: 0, max: 30, step: 0.5 },
  height: { min: 0, max: 30, step: 0.5 },
}

/** The front edge always stays this far from the center of the field (geometry, not a norm). */
const CENTER_HOLE = 8
/** A roof pulled back keeps at least this share of its depth (geometry, not a norm). */
const MIN_DEPTH_SHARE = 0.2
/** The warped roof is cut along its length in pieces at most this long (meters), to follow the points. */
export const ROOF_WARP_STEP = 4

const zeros = () => Array.from({ length: ROOF_POINT_COUNT }, () => 0)

/** The points of a roof nobody touched, symmetric on both axes. */
export function defaultRoofPoints(): RoofPoints {
  return { inner: zeros(), outer: zeros(), height: zeros(), mirror: 'both' }
}

/** Whether the points change nothing (the roof of before phase 30). */
export function isPlainRoof(points: RoofPoints | undefined): boolean {
  return !points || [...points.inner, ...points.outer, ...points.height].every((value) => value === 0)
}

/** The points after one changes (kept in its range), with its mirror points following. */
export function moveRoofPoint(points: RoofPoints, kind: RoofPointKind, index: number, value: number): RoofPoints {
  const { min, max } = ROOF_POINT_RANGES[kind]
  const kept = Math.min(max, Math.max(min, value))
  const values = [...points[kind]]
  for (const i of [index, ...mirrorPartners(index, points.mirror, ROOF_POINT_COUNT)]) values[i] = kept
  return { ...points, [kind]: values }
}

/** The points a user can move on their own with a symmetry: the first of each mirrored group. */
export function independentRoofPoints(mirror: FreeMirror | undefined): number[] {
  return Array.from({ length: ROOF_POINT_COUNT }, (_, i) => i).filter((i) => mirrorPartners(i, mirror, ROOF_POINT_COUNT).every((j) => j > i))
}

/** Another symmetry (undefined = each point alone). The first point of each mirrored group gives its value to the others. */
export function mirrorRoofPoints(points: RoofPoints, mirror: FreeMirror | undefined): RoofPoints {
  const { mirror: _old, ...rest } = points
  let next: RoofPoints = mirror ? { ...rest, mirror } : rest
  if (!mirror) return next
  for (const kind of ['inner', 'outer', 'height'] as const) {
    for (const i of independentRoofPoints(mirror)) next = moveRoofPoint(next, kind, i, next[kind][i])
  }
  return next
}

/**
 * The value between the points, at an angle (radians): a smooth closed curve through them that never
 * goes over the higher or under the lower of two neighbors (monotone cubic), so a limit that holds at
 * the points holds everywhere.
 */
export function roofPointValue(values: readonly number[], angle: number): number {
  const n = values.length
  const u = ((((angle / (2 * Math.PI)) * n) % n) + n) % n
  const i = Math.floor(u) % n
  const t = u - Math.floor(u)
  const at = (k: number) => values[(k + n) % n]
  const step = (k: number) => at(k + 1) - at(k)
  const slope = (k: number) => {
    const a = step(k - 1)
    const b = step(k)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const t2 = t * t
  const t3 = t2 * t
  return at(i) * (2 * t3 - 3 * t2 + 1) + slope(i) * (t3 - 2 * t2 + t) + at(i + 1) * (3 * t2 - 2 * t3) + slope(i + 1) * (t3 - t2)
}

/** A closed line around the center of the field: how far it is at each angle. */
function outlineRadius(placements: readonly SectionPlacement[], layout: PlanLayout, field: StadiumSpec['field'], d: number): (angle: number) => number {
  const points: { angle: number; x: number; z: number }[] = []
  for (const placement of placements) {
    const transform = sectionTransform(placement, field)
    for (const [px, pz] of sectionPlan(placement, layout, field).path(d)) {
      const [x, , z] = applyTransform(transform, [px, 0, pz])
      points.push({ angle: Math.atan2(z, x), x, z })
    }
  }
  points.sort((a, b) => a.angle - b.angle)
  return (angle) => {
    const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle))
    // The first point past the angle (binary search); before the first and after the last it wraps.
    let low = 0
    let high = points.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (points[middle].angle > wrapped) high = middle
      else low = middle + 1
    }
    const a = points[(low - 1 + points.length) % points.length]
    const b = points[low % points.length]
    const cos = Math.cos(wrapped)
    const sin = Math.sin(wrapped)
    // Where the ray crosses the segment a -> b.
    const bottom = cos * (b.z - a.z) - sin * (b.x - a.x)
    const radius = (a.x * b.z - a.z * b.x) / bottom
    return Math.abs(bottom) > 1e-9 && Number.isFinite(radius) && radius > 0 ? radius : Math.hypot(a.x, a.z)
  }
}

const ALL: SectionPlacement[] = [
  ...(['north', 'south', 'east', 'west'] as const).map((side) => ({ kind: 'side' as const, side })),
  ...(['ne', 'nw', 'se', 'sw'] as const).map((corner) => ({ kind: 'corner' as const, corner })),
]

/** The warp of one piece of roof (one span). Everything in world coordinates. */
export interface SpanWarp {
  /** A point of the roof, or of something that hangs from it, where the points take it. */
  move: (p: Vec3) => Vec3
  /** The same, but only up (the back wall grows, it does not slide). */
  lift: (p: Vec3) => Vec3
  /** The span of the roof as it is at an angle. */
  spanAt: (angle: number) => RoofSpan
  /** How far from the center of the field the plain front edge and the back wall are, at an angle. */
  radius: (angle: number) => { front: number; back: number }
  /**
   * The place of the plain roof that ends up at (x, z): its distance from the field line, and how much
   * higher the roof is now there.
   */
  source: (x: number, z: number) => { d: number; up: number }
}

export interface RoofWarp {
  points: RoofPoints
  over: (span: RoofSpan) => SpanWarp
  /** The eaves at an angle. */
  outer: (angle: number) => number
  /** Smallest `inner` and smallest and greatest `height` anywhere. */
  minInner: number
  minHeight: number
  maxHeight: number
}

/** The angle of a world point seen from the center of the field. */
export function angleAt(x: number, z: number): number {
  return Math.atan2(z, x)
}

/** What the shape of a roof depends on besides the stands: its points and its catalogue design. */
export type ShapedRoof = Pick<Roof, 'points' | 'style' | 'design'>

/** The points of the user plus the ones of the catalogue design (phase 30, step 3). */
function withDesign(points: RoofPoints, roof: ShapedRoof): RoofPoints {
  const look = roofLook(roof)
  if (typeof look === 'string' || !look.shape) return points
  const { shape } = look
  const add = (kind: RoofPointKind) => (shape[kind] ? points[kind].map((value, i) => value + shape[kind]![i]) : points[kind])
  return { ...points, inner: add('inner'), outer: add('outer'), height: add('height') }
}

/** The warp of a stadium's roof, or null when its points (and its design) change nothing. */
export function roofWarp(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'> & { roof: ShapedRoof }): RoofWarp | null {
  const points = spec.roof.points ?? defaultRoofPoints()
  return isPlainRoof(withDesign(points, spec.roof)) ? null : roofWarper(spec)(points)
}

/** The warp of a stadium's roof for any points of the user (the ones of its design are added): the outlines are measured once (dragging tries many points). */
export function roofWarper(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'> & { roof: ShapedRoof }): (points: RoofPoints) => RoofWarp {
  const layout = resolvePlanLayout(spec)
  const outlines = new Map<number, (angle: number) => number>()
  const outline = (d: number) => {
    let found = outlines.get(d)
    if (!found) outlines.set(d, (found = outlineRadius(ALL, layout, spec.field, d)))
    return found
  }
  const over = (points: RoofPoints, span: RoofSpan): SpanWarp => {
    const front = outline(span.dFront)
    const back = outline(span.dBack)
    const slope = (span.heightFront - span.heightBack) / (span.dBack - span.dFront)
    const height = (angle: number) => roofPointValue(points.height, angle)
    const inner = (angle: number, rFront: number, rBack: number) =>
      Math.min(rFront - CENTER_HOLE, Math.max(-(1 - MIN_DEPTH_SHARE) * (rBack - rFront), roofPointValue(points.inner, angle)))
    return {
      move: ([x, y, z]) => {
        const angle = angleAt(x, z)
        const r = Math.hypot(x, z)
        const rFront = front(angle)
        const rBack = back(angle)
        // 1 at the front edge, 0 at the back wall.
        const share = Math.min(1, Math.max(0, (rBack - r) / (rBack - rFront)))
        const slide = inner(angle, rFront, rBack) * share
        const scale = r > 0 ? (r - slide) / r : 1
        return [x * scale, y + height(angle) + slope * slide, z * scale]
      },
      lift: ([x, y, z]) => [x, y + height(angleAt(x, z)), z],
      spanAt: (angle) => {
        const slide = inner(angle, front(angle), back(angle))
        const up = height(angle)
        return { ...span, dFront: span.dFront - slide, heightFront: span.heightFront + up + slope * slide, heightBack: span.heightBack + up }
      },
      radius: (angle) => ({ front: front(angle), back: back(angle) }),
      source: (x, z) => {
        const angle = angleAt(x, z)
        const rFront = front(angle)
        const rBack = back(angle)
        const slide = inner(angle, rFront, rBack)
        const share = Math.min(1, Math.max(0, (rBack - Math.hypot(x, z)) / (rBack - rFront + slide)))
        return { d: span.dBack - share * (span.dBack - span.dFront), up: height(angle) + slope * slide * share }
      },
    }
  }
  return (own) => {
    const points = withDesign(own, spec.roof)
    return {
    points,
    over: (span) => over(points, span),
    outer: (angle) => roofPointValue(points.outer, angle),
    minInner: Math.min(...points.inner),
    minHeight: Math.min(...points.height),
    maxHeight: Math.max(...points.height),
    }
  }
}

/** How much higher than the plain roof the highest point of a roof with points can be. */
export function warpRise(warp: RoofWarp, span: RoofSpan): number {
  const slope = (span.heightFront - span.heightBack) / (span.dBack - span.dFront)
  return warp.maxHeight + slope * Math.max(0, ...warp.points.inner)
}

/** The span of a roof with points where it reaches least toward the field and is lowest. */
export function narrowestSpan(span: RoofSpan, warp: RoofWarp): RoofSpan {
  const depth = span.dBack - span.dFront
  const slope = (span.heightFront - span.heightBack) / depth
  const dFront = span.dFront - Math.max(-(1 - MIN_DEPTH_SHARE) * depth, warp.minInner)
  const heightBack = span.heightBack + warp.minHeight
  return { ...span, dFront, heightFront: heightBack + slope * (span.dBack - dFront), heightBack }
}

/** A path with more points on it: pieces at most `step` long, counted once at the distance `reference`. */
export function densePath(path: PlanPath, reference: number, step = ROOF_WARP_STEP): PlanPath {
  const line = path(reference)
  const cuts = line.slice(1).map((p, i) => Math.max(1, Math.ceil(Math.hypot(p[0] - line[i][0], p[1] - line[i][1]) / step)))
  return (d) => {
    const points = path(d)
    const out: PlanPoint[] = [points[0]]
    cuts.forEach((count, i) => {
      const [a, b] = [points[i], points[i + 1]]
      for (let k = 1; k <= count; k++) out.push(k === count ? b : [a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count])
    })
    return out
  }
}

/** Faces that were nearly in line before the move (cos of the angle between them) share their light after it. */
const SMOOTH_COS = 0.9

/**
 * A mesh with every vertex moved. The light stays smooth: the two triangles of a bent piece do not face
 * the same way, and with a normal each the roof would look striped. So each vertex gets the average of
 * the triangles that meet there and were in line before; real edges (top, front, underside) stay sharp.
 */
export function moveMesh(mesh: MeshData, move: (p: Vec3) => Vec3): MeshData {
  const { positions: from, normals: old } = mesh
  const positions = new Float32Array(from.length)
  for (let i = 0; i < positions.length; i += 3) positions.set(move([from[i], from[i + 1], from[i + 2]]), i)
  // The normal of each triangle where it ended up, as long as the triangle is big (so big ones count more).
  const faces = new Float32Array(positions.length / 3)
  const meeting = new Map<string, number[]>()
  for (let i = 0; i < positions.length; i += 9) {
    const at = (k: number, axis: number) => positions[i + k * 3 + axis] - positions[i + axis]
    const n = cross([at(1, 0), at(1, 1), at(1, 2)], [at(2, 0), at(2, 1), at(2, 2)])
    faces.set(n, i / 3)
    for (let v = i; v < i + 9; v += 3) {
      const key = `${Math.round(from[v] * 1000)},${Math.round(from[v + 1] * 1000)},${Math.round(from[v + 2] * 1000)}`
      const list = meeting.get(key)
      if (list) list.push(v)
      else meeting.set(key, [v])
    }
  }
  const normals = new Float32Array(old)
  for (const list of meeting.values()) {
    for (const v of list) {
      const sum = [0, 0, 0]
      for (const w of list) {
        if (old[v] * old[w] + old[v + 1] * old[w + 1] + old[v + 2] * old[w + 2] < SMOOTH_COS) continue
        const face = Math.floor(w / 9) * 3
        for (let axis = 0; axis < 3; axis++) sum[axis] += faces[face + axis]
      }
      const size = Math.hypot(sum[0], sum[1], sum[2])
      if (size > 1e-9) normals.set([sum[0] / size, sum[1] / size, sum[2] / size], v)
    }
  }
  return { positions, normals }
}

/** World point -> local frame of a section (undo the move, then the turn; see applyTransform). */
function worldToLocal(placement: SectionPlacement, field: StadiumSpec['field']): (p: Vec3) => Vec3 {
  const { position, rotationY } = sectionTransform(placement, field)
  const cos = Math.cos(rotationY)
  const sin = Math.sin(rotationY)
  return (p) => {
    const x = p[0] - position[0]
    const z = p[2] - position[2]
    return [x * cos - z * sin, p[1] - position[1], x * sin + z * cos]
  }
}

/** The warp in the local frame of a section (its meshes are built there). */
export function localWarp(move: (p: Vec3) => Vec3, placement: SectionPlacement, field: StadiumSpec['field']): (p: Vec3) => Vec3 {
  const transform = sectionTransform(placement, field)
  const back = worldToLocal(placement, field)
  return (p) => back(move(applyTransform(transform, p)))
}

/** The angle of the middle of a section, at the distance d from the field line. */
export function middleAngle(placement: SectionPlacement, layout: PlanLayout, field: StadiumSpec['field'], d: number): number {
  const [px, pz] = pointAtFraction(sectionPlan(placement, layout, field).path(d), 0.5).point
  const [x, , z] = applyTransform(sectionTransform(placement, field), [px, 0, pz])
  return angleAt(x, z)
}

/** A mesh without the triangles that have no area (where the eaves shrink to nothing). */
function withoutEmptyTriangles({ positions: p, normals }: MeshData): MeshData {
  const kept: number[] = []
  for (let i = 0; i < p.length; i += 9) {
    const u: Vec3 = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]]
    const v: Vec3 = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]
    if (Math.hypot(...cross(u, v)) > 1e-4) kept.push(i)
  }
  const pick = (data: Float32Array) => {
    const out = new Float32Array(kept.length * 9)
    kept.forEach((i, k) => out.set(data.subarray(i, i + 9), k * 9))
    return out
  }
  return { positions: pick(p), normals: pick(normals) }
}

/**
 * The eaves of one section: a flat board from the back of the roof outward, as long as the `outer`
 * points say. `path` is the (dense) plan of the section in its local frame, `back` where the roof ends,
 * `bottom` and `top` the heights of the board before the warp.
 */
export function buildEaves(
  placement: SectionPlacement,
  field: StadiumSpec['field'],
  path: PlanPath,
  back: number,
  bottom: number,
  top: number,
  warp: RoofWarp,
  over: SpanWarp,
): MeshData | null {
  if (warp.points.outer.every((value) => value === 0)) return null
  const line = path(back)
  if (polylineLength(line) < 1e-6) return null
  const transform = sectionTransform(placement, field)
  const cut = line.map(([x, z]) => {
    const p = applyTransform(transform, [x, 0, z])
    const angle = angleAt(p[0], p[2])
    const scale = 1 + Math.max(0, warp.outer(angle)) / Math.hypot(p[0], p[2])
    return { near: p, far: [p[0] * scale, 0, p[2] * scale] as Vec3, width: Math.max(0, warp.outer(angle)) }
  })
  const out = new TriangleBuilder()
  const at = (p: Vec3, y: number): Vec3 => over.lift([p[0], y, p[2]])
  for (let i = 0; i < cut.length - 1; i++) {
    const [a, b] = [cut[i], cut[i + 1]]
    if (a.width + b.width < 1e-3) continue
    out.quad(at(a.near, top), at(b.near, top), at(b.far, top), at(a.far, top), [0, 1, 0])
    out.quad(at(a.near, bottom), at(b.near, bottom), at(b.far, bottom), at(a.far, bottom), [0, -1, 0])
    const outward: Vec3 = [a.far[0] + b.far[0], 0, a.far[2] + b.far[2]]
    out.quad(at(a.far, bottom), at(b.far, bottom), at(b.far, top), at(a.far, top), outward)
  }
  // Both ends (seen where the next section has no roof).
  for (const [end, next] of [
    [cut[0], cut[1]],
    [cut[cut.length - 1], cut[cut.length - 2]],
  ]) {
    out.quad(at(end.near, bottom), at(end.far, bottom), at(end.far, top), at(end.near, top), [end.near[0] - next.near[0], 0, end.near[2] - next.near[2]])
  }
  return moveMesh(withoutEmptyTriangles(out.build()), worldToLocal(placement, field))
}
