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

/**
 * Stretches a closed convex profile along a straight side, from u = -length/2 to +length/2,
 * and closes both ends. Local frame: x = u, y = y, z = d.
 */
export function extrudeProfile(out: TriangleBuilder, profile: ProfilePoint[], length: number) {
  if (profile.length < 3 || length <= 0) return
  const u0 = -length / 2
  const u1 = length / 2
  const normals = profileEdgeNormals(profile)

  profile.forEach((a, i) => {
    const b = profile[(i + 1) % profile.length]
    const [nd, ny] = normals[i]
    out.quad([u0, a[1], a[0]], [u1, a[1], a[0]], [u1, b[1], b[0]], [u0, b[1], b[0]], [0, ny, nd])
  })

  // End caps: the profile itself, split into triangles from its first point (a "fan").
  for (const [u, normal] of [[u0, [-1, 0, 0]], [u1, [1, 0, 0]]] as const) {
    for (let i = 1; i < profile.length - 1; i++) {
      const p0 = profile[0]
      const p1 = profile[i]
      const p2 = profile[i + 1]
      out.triangle([u, p0[1], p0[0]], [u, p1[1], p1[0]], [u, p2[1], p2[0]], [...normal])
    }
  }
}

/**
 * Turns a closed convex profile around a 90° corner arc (d is used as the radius),
 * in `segments` straight slices, and closes both ends.
 * Corner local frame: point = (r·sin θ, y, r·cos θ), θ from 0 to 90°.
 */
export function sweepProfile(out: TriangleBuilder, profile: ProfilePoint[], segments: number) {
  if (profile.length < 3 || segments < 1) return
  const normals = profileEdgeNormals(profile)
  const sliceAngle = Math.PI / 2 / segments

  for (let k = 0; k < segments; k++) {
    const a = k * sliceAngle
    const b = (k + 1) * sliceAngle
    const outward = cornerDirection((a + b) / 2)
    profile.forEach((p, i) => {
      const q = profile[(i + 1) % profile.length]
      const [nd, ny] = normals[i]
      const normal: Vec3 = [outward[0] * nd, ny, outward[2] * nd]
      out.quad(cornerPoint(p[0], p[1], a), cornerPoint(p[0], p[1], b), cornerPoint(q[0], q[1], b), cornerPoint(q[0], q[1], a), normal)
    })
  }

  // End caps: at θ = 0 the cap faces local -X, at θ = 90° it faces local -Z.
  for (const [theta, normal] of [[0, [-1, 0, 0]], [Math.PI / 2, [0, 0, -1]]] as const) {
    for (let i = 1; i < profile.length - 1; i++) {
      const p0 = profile[0]
      const p1 = profile[i]
      const p2 = profile[i + 1]
      out.triangle(cornerPoint(p0[0], p0[1], theta), cornerPoint(p1[0], p1[1], theta), cornerPoint(p2[0], p2[1], theta), [
        ...normal,
      ])
    }
  }
}
