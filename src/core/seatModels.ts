// The seat models (phase 11), made by code: no 3D files.
// Pure functions: no React, no three.js (the scene turns the result into a geometry).
//
// Every model is drawn for a 0.50 m slot and faces the field (local -Z), with the
// backrest on the +Z side and the floor at y = 0. Wider seats (VIP, tribune) are the
// same model stretched sideways by the seat matrix (see seatLayout.ts).
//
// Each model is a few blocks. The bottom face of a block is never seen (it sits on the
// step or on another block), so it is left out: 10 triangles per block.
//
//   simple   = seat + low backrest                            (2 blocks, 20 triangles)
//   highBack = seat + tall backrest                           (2 blocks, 20 triangles)
//   armchair = base, cushion, reclined backrest, 2 armrests   (5 blocks, 50 triangles)

import { type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { SeatModel } from './spec'

/** Every seat model, in the order the panel shows them. */
export const SEAT_MODELS: readonly SeatModel[] = ['simple', 'highBack', 'armchair']

/**
 * A block from its 8 corners: the 4 bottom ones then the 4 top ones, each group in the order
 * (left-front, right-front, right-back, left-back). Left = -X, front = -Z (toward the field).
 * The faces are given their real normals, so a tilted block (reclined backrest) is lit right.
 */
function block(out: TriangleBuilder, corners: readonly Vec3[]) {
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

/** A straight block from x0..x1, y0..y1, z0..z1. */
function box(out: TriangleBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  block(out, [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
    [x0, y1, z0],
    [x1, y1, z0],
    [x1, y1, z1],
    [x0, y1, z1],
  ])
}

/**
 * A backrest from y0 to y1, `thickness` deep, starting at z = zFront and leaning
 * back by `lean` meters at the top (0 = upright).
 */
function backrest(out: TriangleBuilder, halfWidth: number, y0: number, y1: number, zFront: number, thickness: number, lean: number) {
  const x0 = -halfWidth
  const x1 = halfWidth
  const z0 = zFront
  const z1 = zFront + thickness
  block(out, [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
    [x0, y1, z0 + lean],
    [x1, y1, z0 + lean],
    [x1, y1, z1 + lean],
    [x0, y1, z1 + lean],
  ])
}

/** The triangles of one seat model. */
export function buildSeatModel(model: SeatModel): MeshData {
  const out = new TriangleBuilder()
  if (model === 'armchair') {
    // Upholstered VIP armchair: narrower base, thick cushion, reclined backrest, armrests.
    box(out, -0.17, 0.17, 0, 0.3, -0.16, 0.16) // base
    box(out, -0.19, 0.19, 0.3, 0.44, -0.22, 0.18) // cushion
    backrest(out, 0.19, 0.3, 1.0, 0.14, 0.1, 0.1) // backrest, leaning 10 cm back
    box(out, -0.24, -0.19, 0.3, 0.62, -0.18, 0.2) // left armrest
    box(out, 0.19, 0.24, 0.3, 0.62, -0.18, 0.2) // right armrest
  } else {
    // Plastic stadium seat: a block (seat + base) and a backrest.
    box(out, -0.22, 0.22, 0, 0.42, -0.2, 0.2)
    const top = model === 'highBack' ? 1.02 : 0.77
    backrest(out, 0.22, 0.42, top, 0.14, 0.06, 0)
  }
  return out.build()
}
