// Small toolkit to build triangle meshes as plain number arrays.
// Pure functions: no React, no three.js. Used by the stands, the roof and,
// later, other generated parts of the stadium.
//
// Shapes are often described by a PROFILE: a closed outline seen from the side,
// as points (d, y), where d = distance out from the field line and y = height.
// - extrudeProfile() stretches a profile along a straight side (local u axis).
// - sweepProfile() turns a profile around a 90° corner arc (d becomes the radius).
// Local frames are the same as in standGeometry.ts.

export type Vec3 = [number, number, number]
/** A point of a profile: [d, y]. */
export type ProfilePoint = [number, number]

/** Flat triangle data, ready to become a three.js BufferGeometry. */
export interface MeshData {
  /** x, y, z of every vertex; every 3 vertices form a triangle. */
  positions: Float32Array
  /** Normal (the direction the surface faces) of every vertex. */
  normals: Float32Array
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/** Collects triangles. Every face is given the direction it must face (its normal). */
export class TriangleBuilder {
  positions: number[] = []
  normals: number[] = []

  /** Adds the triangle p0-p1-p2, facing `normal`. */
  triangle(p0: Vec3, p1: Vec3, p2: Vec3, normal: Vec3) {
    // three.js only draws the "front" of a triangle, decided by the order of its corners.
    // If the order would make it face the wrong way, reverse it.
    const facing = cross(subtract(p1, p0), subtract(p2, p0))
    const corners = dot(facing, normal) >= 0 ? [p0, p1, p2] : [p0, p2, p1]
    for (const corner of corners) {
      this.positions.push(...corner)
      this.normals.push(...normal)
    }
  }

  /** Adds the rectangle p0-p1-p2-p3 (corners in order around it), facing `normal`. */
  quad(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, normal: Vec3) {
    this.triangle(p0, p1, p2, normal)
    this.triangle(p0, p2, p3, normal)
  }

  build(): MeshData {
    return { positions: new Float32Array(this.positions), normals: new Float32Array(this.normals) }
  }
}

/**
 * A block from its 8 corners: the 4 bottom ones then the 4 top ones, each group in the order
 * (left-front, right-front, right-back, left-back). Left = -X, front = -Z (toward the field).
 * The faces are given their real normals, so a tilted block (reclined backrest) is lit right.
 * The bottom face is left out: blocks always stand on something (step, floor).
 */
export function block(out: TriangleBuilder, corners: readonly Vec3[]) {
  const [b0, b1, b2, b3, t0, t1, t2, t3] = corners
  const face = (p: Vec3, q: Vec3, r: Vec3, s: Vec3) => {
    // Normal of the face, pointing away from the middle of the block.
    const u: Vec3 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]
    const v: Vec3 = [s[0] - q[0], s[1] - q[1], s[2] - q[2]]
    let n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const centre = corners.reduce<Vec3>((c, k) => [c[0] + k[0] / 8, c[1] + k[1] / 8, c[2] + k[2] / 8], [0, 0, 0])
    const mid: Vec3 = [(p[0] + r[0]) / 2 - centre[0], (p[1] + r[1]) / 2 - centre[1], (p[2] + r[2]) / 2 - centre[2]]
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = [-n[0], -n[1], -n[2]]
    const length = Math.hypot(n[0], n[1], n[2])
    out.quad(p, q, r, s, [n[0] / length, n[1] / length, n[2] / length])
  }
  face(t0, t1, t2, t3) // top
  face(b0, b1, t1, t0) // front
  face(b1, b2, t2, t1) // right
  face(b2, b3, t3, t2) // back
  face(b3, b0, t0, t3) // left
}

/** Joins several meshes into one (same triangles, one after the other). */
export function mergeMeshData(parts: readonly MeshData[]): MeshData {
  const total = (key: keyof MeshData) => parts.reduce((sum, part) => sum + part[key].length, 0)
  const positions = new Float32Array(total('positions'))
  const normals = new Float32Array(total('normals'))
  let offset = 0
  for (const part of parts) {
    positions.set(part.positions, offset)
    normals.set(part.normals, offset)
    offset += part.positions.length
  }
  return { positions, normals }
}

/** Direction of angle θ in a corner's local frame, at ground level. */
export function cornerDirection(theta: number): Vec3 {
  return [Math.sin(theta), 0, Math.cos(theta)]
}

/** Point at distance r, height y and angle θ in a corner's local frame. */
export function cornerPoint(r: number, y: number, theta: number): Vec3 {
  return [r * Math.sin(theta), y, r * Math.cos(theta)]
}

/**
 * For each edge of a closed CONVEX profile, its outward normal in the (d, y) plane.
 * "Outward" = pointing away from the middle of the profile.
 */
function profileEdgeNormals(profile: ProfilePoint[]): ProfilePoint[] {
  const cd = profile.reduce((sum, p) => sum + p[0], 0) / profile.length
  const cy = profile.reduce((sum, p) => sum + p[1], 0) / profile.length
  return profile.map((a, i) => {
    const b = profile[(i + 1) % profile.length]
    const ed = b[0] - a[0]
    const ey = b[1] - a[1]
    const length = Math.hypot(ed, ey) || 1
    let n: ProfilePoint = [ey / length, -ed / length]
    // Flip it if it points toward the middle of the profile.
    const midD = (a[0] + b[0]) / 2 - cd
    const midY = (a[1] + b[1]) / 2 - cy
    if (n[0] * midD + n[1] * midY < 0) n = [-n[0], -n[1]]
    return n
  })
}

/** A point seen from above, in a section's local frame: [x, z]. */
export type PlanPoint = [number, number]

/**
 * The plan of a section: for a distance d from the field line, the line a row follows,
 * seen from above, as points [x, z] in the section's local frame. Every d must give the
 * same number of points (point i at one d joins point i at another d).
 * The points run so that "away from the field" is to the left of the direction of travel:
 * for a segment with direction (tx, tz), the outward direction is (-tz, tx).
 */
export type PlanPath = (d: number) => PlanPoint[]

/** A straight side, from u = -length/2 to +length/2 (local x), at z = d. */
export function straightPath(length: number): PlanPath {
  return (d) => [
    [-length / 2, d],
    [length / 2, d],
  ]
}

/** A 90° arc of radius d around the local origin, in `segments` straight slices (θ from 0 to 90°). */
export function arcPath(segments: number): PlanPath {
  return (d) => {
    const points: PlanPoint[] = []
    for (let k = 0; k <= segments; k++) {
      const theta = (k / segments) * (Math.PI / 2)
      points.push([d * Math.sin(theta), d * Math.cos(theta)])
    }
    return points
  }
}

/** Unit direction from a to b (or null if they are the same point). */
function direction(a: PlanPoint, b: PlanPoint): PlanPoint | null {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  return length < 1e-9 ? null : [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
}

/** Direction of segment i, measured on the path at d1 (or at d2 if it is a single point there). */
function segmentDirection(pa: PlanPoint[], pb: PlanPoint[], i: number): PlanPoint {
  return direction(pb[i], pb[i + 1]) ?? direction(pa[i], pa[i + 1]) ?? [1, 0]
}

/**
 * Draws the surface swept by the profile edge a -> b (points [d, y]) along the whole path,
 * one quad per path segment, facing `normal` (given in the profile plane: [toward d, toward y]).
 */
export function pathSurface(out: TriangleBuilder, path: PlanPath, a: ProfilePoint, b: ProfilePoint, normal: ProfilePoint) {
  const pa = path(a[0])
  const pb = path(b[0])
  const [nd, ny] = normal
  for (let i = 0; i < pa.length - 1; i++) {
    const [tx, tz] = segmentDirection(pa, pb, i)
    out.quad(
      [pa[i][0], a[1], pa[i][1]],
      [pa[i + 1][0], a[1], pa[i + 1][1]],
      [pb[i + 1][0], b[1], pb[i + 1][1]],
      [pb[i][0], b[1], pb[i][1]],
      [-tz * nd, ny, tx * nd],
    )
  }
}

/**
 * Closes both ends of the path with a convex outline (points [d, y]), split into a fan of
 * triangles. The start cap faces back along the path, the end cap forward.
 */
export function pathCaps(out: TriangleBuilder, path: PlanPath, outline: ProfilePoint[]) {
  if (outline.length < 3) return
  const reference = path(Math.max(...outline.map((p) => p[0])))
  const n = reference.length
  const start = direction(reference[0], reference[1]) ?? [1, 0]
  const end = direction(reference[n - 2], reference[n - 1]) ?? [1, 0]
  const ends: [number, Vec3][] = [
    [0, [-start[0], 0, -start[1]]],
    [n - 1, [end[0], 0, end[1]]],
  ]
  for (const [index, normal] of ends) {
    const at = (p: ProfilePoint): Vec3 => {
      const point = path(p[0])[index]
      return [point[0], p[1], point[1]]
    }
    for (let i = 1; i < outline.length - 1; i++) out.triangle(at(outline[0]), at(outline[i]), at(outline[i + 1]), normal)
  }
}

/** Sweeps a closed CONVEX profile along a plan path and closes both ends. */
export function sweepAlongPath(out: TriangleBuilder, profile: ProfilePoint[], path: PlanPath) {
  if (profile.length < 3) return
  const normals = profileEdgeNormals(profile)
  profile.forEach((a, i) => pathSurface(out, path, a, profile[(i + 1) % profile.length], normals[i]))
  pathCaps(out, path, profile)
}

/**
 * Stretches a closed convex profile along a straight side, from u = -length/2 to +length/2,
 * and closes both ends. Local frame: x = u, y = y, z = d.
 */
export function extrudeProfile(out: TriangleBuilder, profile: ProfilePoint[], length: number) {
  if (length <= 0) return
  sweepAlongPath(out, profile, straightPath(length))
}

/**
 * Turns a closed convex profile around a 90° corner arc (d is used as the radius),
 * in `segments` straight slices, and closes both ends.
 * Corner local frame: point = (r·sin θ, y, r·cos θ), θ from 0 to 90°.
 */
export function sweepProfile(out: TriangleBuilder, profile: ProfilePoint[], segments: number) {
  if (segments < 1) return
  sweepAlongPath(out, profile, arcPath(segments))
}

/** Length of a polyline, in meters. */
export function polylineLength(points: readonly PlanPoint[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return total
}

/** The point at a fraction (0..1) of a polyline's length, and the direction of the polyline there. */
export function pointAtFraction(points: readonly PlanPoint[], fraction: number): { point: PlanPoint; direction: PlanPoint } {
  const target = fraction * polylineLength(points)
  let walked = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (segment > 0 && (walked + segment >= target || i === points.length - 1)) {
      const t = Math.min(1, Math.max(0, (target - walked) / segment))
      return {
        point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        direction: [(b[0] - a[0]) / segment, (b[1] - a[1]) / segment],
      }
    }
    walked += segment
  }
  return { point: points[0], direction: [1, 0] }
}

/** Fraction (0..1) of a polyline's length at the point of it closest to (x, z). */
export function fractionAlong(points: readonly PlanPoint[], x: number, z: number): number {
  let walked = 0
  let best = Infinity
  let at = 0
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]
    const dx = points[i][0] - ax
    const dz = points[i][1] - az
    const size = Math.hypot(dx, dz)
    const t = size > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (size * size))) : 0
    const distance = (ax + t * dx - x) ** 2 + (az + t * dz - z) ** 2
    if (distance < best) {
      best = distance
      at = walked + t * size
    }
    walked += size
  }
  return walked > 0 ? at / walked : 0
}

/**
 * The piece of a path between two fractions of its length (they may change with d). The
 * corners of the path kept inside the piece are chosen ONCE, on the path at `referenceD`, so
 * every d gives the same number of points (pathSurface pairs them one to one).
 */
export function subPath(path: PlanPath, from: (d: number) => number, to: (d: number) => number, referenceD: number): PlanPath {
  const reference = path(referenceD)
  const total = polylineLength(reference)
  const fractions: number[] = []
  let walked = 0
  for (let i = 0; i < reference.length; i++) {
    if (i > 0) walked += Math.hypot(reference[i][0] - reference[i - 1][0], reference[i][1] - reference[i - 1][1])
    fractions.push(total > 0 ? walked / total : 0)
  }
  const f0 = from(referenceD)
  const f1 = to(referenceD)
  const inside = fractions.map((f, i) => (f > f0 + 1e-9 && f < f1 - 1e-9 ? i : -1)).filter((i) => i >= 0)
  return (d) => {
    const points = path(d)
    return [pointAtFraction(points, from(d)).point, ...inside.map((i) => points[i]), pointAtFraction(points, to(d)).point]
  }
}
