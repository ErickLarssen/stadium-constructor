// The unit shapes of the repeated pieces of a facade (phase 29): 1 × 1 (x along the wall, y up,
// centered) and 1 deep (z from 0 at the wall to 1 outside). The back, against the wall, is left
// open. Pure functions: each shape is made once and repeated with an InstancedMesh.

import { cross, type MeshData, subtract, TriangleBuilder, type Vec3 } from '../meshBuilder'
import type { PieceShape } from './types'

type Point = [number, number]

const unit = (v: Vec3): Vec3 => {
  const size = Math.hypot(...v) || 1
  return [v[0] / size, v[1] / size, v[2] / size]
}

/** A triangle facing away from the middle of the wall side of the shape. */
function face(out: TriangleBuilder, a: Vec3, b: Vec3, c: Vec3, away: Vec3 = [0, 0, -1]) {
  let n = unit(cross(subtract(b, a), subtract(c, a)))
  const middle: Vec3 = [(a[0] + b[0] + c[0]) / 3 - away[0], (a[1] + b[1] + c[1]) / 3 - away[1], (a[2] + b[2] + c[2]) / 3 - away[2]]
  if (n[0] * middle[0] + n[1] * middle[1] + n[2] * middle[2] < 0) n = [-n[0], -n[1], -n[2]]
  out.triangle(a, b, c, n)
}

/** A plate: a convex outline (around the center) at z = 1, scaled by `top`, with its edge down to the wall. */
function plate(outline: Point[], top = 1): MeshData {
  const out = new TriangleBuilder()
  const n = outline.length
  for (let i = 0; i < n; i++) {
    const [ax, ay] = outline[i]
    const [bx, by] = outline[(i + 1) % n]
    const a0: Vec3 = [ax, ay, 0]
    const b0: Vec3 = [bx, by, 0]
    const a1: Vec3 = [ax * top, ay * top, 1]
    const b1: Vec3 = [bx * top, by * top, 1]
    face(out, a0, b0, b1)
    face(out, a0, b1, a1)
    if (i > 0 && i < n - 1) out.triangle([outline[0][0] * top, outline[0][1] * top, 1], a1, b1, [0, 0, 1])
  }
  return out.build()
}

/** A smooth cushion over a square (power 4) or a rhombus (power 1) outline. */
function cushion(rhombus: boolean): MeshData {
  const N = 6
  const positions: number[] = []
  const normals: number[] = []
  const at = (u: number, v: number): Vec3 => {
    // u, v from -1 to 1 over the square; the rhombus is the square turned and squeezed.
    const [x, y] = rhombus ? [(u + v) / 2, (v - u) / 2] : [u, v]
    return [x / 2, y / 2, Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v ** 4)))]
  }
  const normalAt = (u: number, v: number): Vec3 => {
    const e = 0.04
    const [u0, u1, v0, v1] = [Math.max(-1, u - e), Math.min(1, u + e), Math.max(-1, v - e), Math.min(1, v + e)]
    const n = unit(cross(subtract(at(u1, v), at(u0, v)), subtract(at(u, v1), at(u, v0))))
    return n[2] < 0 ? [-n[0], -n[1], -n[2]] : n
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const c = (k: number) => Math.sin(((k / N) * 2 - 1) * (Math.PI / 2))
      const corners: Point[] = [[c(i), c(j)], [c(i + 1), c(j)], [c(i + 1), c(j + 1)], [c(i), c(j + 1)]]
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(...at(...corners[k]))
        normals.push(...normalAt(...corners[k]))
      }
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals) }
}

const ring = (sides: number, start: number, radius = 0.5): Point[] =>
  Array.from({ length: sides }, (_, i) => {
    const a = start + (i / sides) * 2 * Math.PI
    return [Math.cos(a) * radius, Math.sin(a) * radius]
  })

/** A panel with an arch cut out of it, standing on the bottom edge. */
function arch(pointed: boolean): MeshData {
  const out = new TriangleBuilder()
  const half = 0.36
  const spring = 0.02
  const rise = 0.36
  const N = 10
  // The edge of the opening, from the left foot to the right foot.
  const edge: Point[] = [[-half, -0.5]]
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const x = -half + 2 * half * t
    const k = Math.abs(x) / half
    edge.push([x, spring + rise * (pointed ? Math.sqrt(1 - k * k * 0.25 - k * 0.75) : Math.sqrt(1 - k * k))])
  }
  edge.push([half, -0.5])
  const front = (a: Point, b: Point, c: Point, d: Point) => {
    out.quad([...a, 1], [...b, 1], [...c, 1], [...d, 1], [0, 0, 1])
  }
  front([-0.5, -0.5], [-half, -0.5], [-half, 0.5], [-0.5, 0.5])
  front([half, -0.5], [0.5, -0.5], [0.5, 0.5], [half, 0.5])
  for (let i = 1; i < edge.length - 2; i++) front(edge[i], edge[i + 1], [edge[i + 1][0], 0.5], [edge[i][0], 0.5])
  // The inside of the opening, facing its middle.
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i]
    const b = edge[i + 1]
    const n = unit([-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2 - 0.1, 0])
    const side: Vec3 = unit([b[1] - a[1], a[0] - b[0], 0])
    const toward = side[0] * n[0] + side[1] * n[1] < 0 ? ([-side[0], -side[1], 0] as Vec3) : side
    out.quad([...a, 0], [...b, 0], [...b, 1], [...a, 1], toward)
  }
  out.quad([-0.5, 0.5, 0], [0.5, 0.5, 0], [0.5, 0.5, 1], [-0.5, 0.5, 1], [0, 1, 0])
  return out.build()
}

function build(shape: PieceShape): MeshData {
  switch (shape) {
    case 'box':
      return plate([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]])
    case 'dome':
      return cushion(false)
    case 'diamond':
      return cushion(true)
    case 'hex':
      return plate(ring(6, 0), 0.82)
    case 'disc':
      return plate(ring(12, 0), 0.9)
    case 'triangle':
      return plate([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]], 0.85)
    case 'triangleDown':
      return plate([[-0.5, 0.5], [0, -0.5], [0.5, 0.5]], 0.85)
    case 'scale': {
      const round = Array.from({ length: 7 }, (_, i): Point => {
        const a = Math.PI + (i / 6) * Math.PI
        return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]
      })
      return plate([...round, [0.5, 0.5], [-0.5, 0.5]], 0.94)
    }
    case 'pyramid': {
      const out = new TriangleBuilder()
      const base: Vec3[] = [[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]]
      base.forEach((a, i) => face(out, a, base[(i + 1) % 4], [0, 0, 1]))
      return out.build()
    }
    case 'column': {
      const out = new TriangleBuilder()
      const N = 6
      for (let i = 0; i < N; i++) {
        const p = (k: number): Point => [-Math.cos((k / N) * Math.PI) / 2, Math.sin((k / N) * Math.PI)]
        const [a, b] = [p(i), p(i + 1)]
        const m = unit([(a[0] + b[0]) * 2, 0, a[1] + b[1]])
        out.quad([a[0], -0.5, a[1]], [b[0], -0.5, b[1]], [b[0], 0.5, b[1]], [a[0], 0.5, a[1]], m)
        out.triangle([0, 0.5, 0], [a[0], 0.5, a[1]], [b[0], 0.5, b[1]], [0, 1, 0])
      }
      return out.build()
    }
    case 'wedge': {
      const out = new TriangleBuilder()
      const b = (x: number): Vec3 => [x, -0.5, 1]
      const t = (x: number): Vec3 => [x, 0.5, 0.2]
      out.quad(b(-0.5), b(0.5), t(0.5), t(-0.5), unit([0, 0.8, 1]))
      for (const x of [-0.5, 0.5]) out.quad([x, -0.5, 0], b(x), t(x), [x, 0.5, 0], [Math.sign(x), 0, 0])
      out.quad([-0.5, 0.5, 0], [0.5, 0.5, 0], t(0.5), t(-0.5), [0, 1, 0])
      return out.build()
    }
    case 'beam': {
      const out = new TriangleBuilder()
      const c = (x: number, y: number, z: number): Vec3 => [x / 2, y / 2, (z + 1) / 2]
      for (const s of [-1, 1]) {
        out.quad(c(s, -1, -1), c(s, 1, -1), c(s, 1, 1), c(s, -1, 1), [s, 0, 0])
        out.quad(c(-1, s, -1), c(1, s, -1), c(1, s, 1), c(-1, s, 1), [0, s, 0])
        out.quad(c(-1, -1, s), c(1, -1, s), c(1, 1, s), c(-1, 1, s), [0, 0, s])
      }
      return out.build()
    }
    case 'rod': {
      // Six sides, lit as if it were round.
      const out = new TriangleBuilder()
      const sides = ring(6, 0)
      sides.forEach(([x, z], i) => {
        const [x2, z2] = sides[(i + 1) % 6]
        const at = (px: number, pz: number, y: number): Vec3 => [px, y, pz + 0.5]
        out.quad(at(x, z, -0.5), at(x2, z2, -0.5), at(x2, z2, 0.5), at(x, z, 0.5), unit([x + x2, 0, z + z2]))
        for (const y of [-0.5, 0.5]) out.triangle(at(0, 0, y), at(x, z, y), at(x2, z2, y), [0, Math.sign(y), 0])
      })
      return out.build()
    }
    case 'archRound':
      return arch(false)
    case 'archPointed':
      return arch(true)
    case 'bush': {
      const out = new TriangleBuilder()
      const base = ring(6, 0.3).map(([x, y]): Vec3 => [x, y, 0])
      const mid = ring(6, 0.8, 0.4).map(([x, y]): Vec3 => [x, y, 0.65])
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6
        face(out, base[i], base[j], mid[i])
        face(out, base[j], mid[j], mid[i])
        face(out, mid[i], mid[j], [0, 0, 1])
      }
      return out.build()
    }
  }
}

const made = new Map<PieceShape, MeshData>()

/** The triangles of a shape (made once). */
export function pieceShape(shape: PieceShape): MeshData {
  let mesh = made.get(shape)
  if (!mesh) made.set(shape, (mesh = build(shape)))
  return mesh
}

export const shapeTriangles = (shape: PieceShape): number => pieceShape(shape).positions.length / 9
