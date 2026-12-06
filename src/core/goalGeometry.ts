// The goals (phase 13): posts, crossbar, net supports and the net, made by code.
// Pure functions: no React, no three.js.
//
// One goal is built in its own frame: the goal line at x = 0, the net behind it (x > 0, away
// from the field), z across the mouth, y up. The scene puts one at each end of the field.
//
// Net styles (seen from the side, x = depth behind the goal line):
//   box  = flat top going back from the crossbar, then the back slopes down to the ground
//   veil = "véu de noiva": the net goes up to a high bar behind the goal and falls in a curve
//          down to the ground, like a veil (held by two poles)
//
// The net is a see-through surface plus a grid of lines (the mesh of the net).

import { block, type MeshData, type PlanPoint, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { GoalNetStyle } from './spec'

/** Official goal mouth (inside of the posts) and its height. */
export const GOAL_WIDTH = 7.32
export const GOAL_HEIGHT = 2.44
/** Thickness of the posts and the crossbar. */
export const POST_SIZE = 0.12
/** Thickness of the net supports. */
export const SUPPORT_SIZE = 0.05
/** Size of one mesh hole of the net (the grid lines). */
export const NET_MESH = 0.15
/** Veil: the high bar behind the goal (depth, height) and where the net reaches the ground. */
export const VEIL_BAR: PlanPoint = [1, 3]
export const VEIL_DEPTH = 2.5
/** Box: where the flat top ends, and where the back reaches the ground. */
export const BOX_TOP_DEPTH = 1.5
export const BOX_DEPTH = 2

const HALF = GOAL_WIDTH / 2 + POST_SIZE / 2 // middle of each post

/** The net seen from the side: from the crossbar back to the ground (depth increases). */
export function netProfile(style: GoalNetStyle): PlanPoint[] {
  if (style === 'box') {
    return [
      [0, GOAL_HEIGHT],
      [BOX_TOP_DEPTH, GOAL_HEIGHT],
      [BOX_DEPTH, 0],
    ]
  }
  // Up to the bar, then a quarter ellipse falling to the ground.
  const points: PlanPoint[] = [[0, GOAL_HEIGHT]]
  const steps = 10
  for (let k = 0; k <= steps; k++) {
    const a = ((Math.PI / 2) * k) / steps
    points.push([VEIL_BAR[0] + (VEIL_DEPTH - VEIL_BAR[0]) * Math.sin(a), VEIL_BAR[1] * Math.cos(a)])
  }
  return points
}

/** Height of the net profile at depth `d` (its last, falling part where it goes back up first). */
function profileHeight(profile: readonly PlanPoint[], d: number): number {
  for (let i = profile.length - 1; i > 0; i--) {
    const [d0, h0] = profile[i - 1]
    const [d1, h1] = profile[i]
    if (d >= Math.min(d0, d1) && d <= Math.max(d0, d1) && d1 !== d0) return h0 + ((h1 - h0) * (d - d0)) / (d1 - d0)
  }
  return 0
}

/** A square rod from `a` to `b` (all 6 faces). */
export function rod(out: TriangleBuilder, a: Vec3, b: Vec3, size: number) {
  const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const length = Math.hypot(u[0], u[1], u[2])
  if (length < 1e-6) return
  const unit: Vec3 = [u[0] / length, u[1] / length, u[2] / length]
  // Two directions across the rod.
  const helper: Vec3 = Math.abs(unit[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
  let p = cross(unit, helper)
  const pl = Math.hypot(p[0], p[1], p[2])
  p = [(p[0] / pl) * (size / 2), (p[1] / pl) * (size / 2), (p[2] / pl) * (size / 2)]
  let q = cross(unit, p)
  const ql = Math.hypot(q[0], q[1], q[2])
  q = [(q[0] / ql) * (size / 2), (q[1] / ql) * (size / 2), (q[2] / ql) * (size / 2)]
  const at = (o: Vec3, sp: number, sq: number): Vec3 => [o[0] + p[0] * sp + q[0] * sq, o[1] + p[1] * sp + q[1] * sq, o[2] + p[2] * sp + q[2] * sq]
  const corners = [at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1), at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)]
  block(out, corners)
  // block() leaves out the face at `a`: close it.
  out.quad(corners[0], corners[1], corners[2], corners[3], [-unit[0], -unit[1], -unit[2]])
}

export interface GoalParts {
  /** Posts and crossbar (white). */
  frame: MeshData
  /** Net supports (grey steel). */
  supports: MeshData
  /** The net surface (see-through; drawn from both sides). */
  net: MeshData
  /** The mesh of the net: pairs of points, one line each (x, y, z, x, y, z, ...). */
  netLines: Float32Array
}

/** One goal in its own frame (goal line at x = 0, net toward +x). */
export function buildGoal(style: GoalNetStyle): GoalParts {
  const frame = new TriangleBuilder()
  const supports = new TriangleBuilder()
  const net = new TriangleBuilder()
  const lines: number[] = []
  const line = (a: Vec3, b: Vec3) => lines.push(...a, ...b)

  // Posts and crossbar (the crossbar runs over the posts).
  const top = GOAL_HEIGHT + POST_SIZE / 2
  rod(frame, [0, 0, -HALF], [0, top + POST_SIZE / 2, -HALF], POST_SIZE)
  rod(frame, [0, 0, HALF], [0, top + POST_SIZE / 2, HALF], POST_SIZE)
  rod(frame, [0, top, -HALF - POST_SIZE / 2], [0, top, HALF + POST_SIZE / 2], POST_SIZE)

  const profile = netProfile(style)
  const back = profile[profile.length - 1][0]
  const sides = [-HALF, HALF]

  // Supports.
  if (style === 'box') {
    for (const z of sides) {
      rod(supports, [0, GOAL_HEIGHT, z], [BOX_TOP_DEPTH, GOAL_HEIGHT, z], SUPPORT_SIZE)
      rod(supports, [BOX_TOP_DEPTH, GOAL_HEIGHT, z], [BOX_DEPTH, 0, z], SUPPORT_SIZE)
      rod(supports, [0, 0, z], [BOX_DEPTH, 0, z], SUPPORT_SIZE)
    }
    rod(supports, [BOX_TOP_DEPTH, GOAL_HEIGHT, -HALF], [BOX_TOP_DEPTH, GOAL_HEIGHT, HALF], SUPPORT_SIZE)
  } else {
    // Two poles hold the high bar, a little wider than the goal.
    const wide = HALF + 0.3
    for (const z of [-wide, wide]) rod(supports, [VEIL_BAR[0], 0, z], [VEIL_BAR[0], VEIL_BAR[1], z], SUPPORT_SIZE * 1.5)
    rod(supports, [VEIL_BAR[0], VEIL_BAR[1], -wide], [VEIL_BAR[0], VEIL_BAR[1], wide], SUPPORT_SIZE * 1.5)
  }
  rod(supports, [back, 0, -HALF], [back, 0, HALF], SUPPORT_SIZE) // ground bar at the back

  // Net: the main surface follows the profile across the whole mouth.
  for (let i = 0; i < profile.length - 1; i++) {
    const [d0, h0] = profile[i]
    const [d1, h1] = profile[i + 1]
    const n: Vec3 = [-(h1 - h0), d1 - d0, 0] // facing out of the goal (up/back)
    const size = Math.hypot(n[0], n[1]) || 1
    net.quad([d0, h0, -HALF], [d1, h1, -HALF], [d1, h1, HALF], [d0, h0, HALF], [n[0] / size, n[1] / size, 0])
  }
  // Net sides: from the post back to the profile, down to the ground (a fan from the foot of the post).
  for (const z of sides) {
    const out: Vec3 = [0, 0, Math.sign(z)]
    for (let i = 0; i < profile.length - 1; i++) {
      net.triangle([0, 0, z], [profile[i][0], profile[i][1], z], [profile[i + 1][0], profile[i + 1][1], z], out)
    }
  }

  // The mesh lines. Main surface: along the mouth at every NET_MESH of the profile...
  let walked = 0
  for (let i = 0; i < profile.length - 1; i++) {
    const [d0, h0] = profile[i]
    const [d1, h1] = profile[i + 1]
    const length = Math.hypot(d1 - d0, h1 - h0)
    for (let s = Math.ceil(walked / NET_MESH) * NET_MESH - walked; s < length; s += NET_MESH) {
      const t = s / length
      const d = d0 + (d1 - d0) * t
      const h = h0 + (h1 - h0) * t
      line([d, h, -HALF], [d, h, HALF])
    }
    walked += length
  }
  // ...and following the profile at every NET_MESH across the mouth.
  for (let z = -HALF; z <= HALF + 1e-9; z += NET_MESH) {
    for (let i = 0; i < profile.length - 1; i++) line([profile[i][0], profile[i][1], z], [profile[i + 1][0], profile[i + 1][1], z])
  }
  // Sides: vertical lines from the ground to the net, and level lines from the post back to the net.
  const topHeight = Math.max(...profile.map((p) => p[1]))
  for (const z of sides) {
    for (let d = NET_MESH; d < back; d += NET_MESH) line([d, 0, z], [d, profileHeight(profile, d), z])
    for (let y = NET_MESH; y < topHeight; y += NET_MESH) {
      // Where the falling part of the net is at this height (from the back).
      let reach = 0
      for (let i = profile.length - 1; i > 0; i--) {
        const [d0, h0] = profile[i - 1]
        const [d1, h1] = profile[i]
        if ((y - h0) * (y - h1) <= 0 && h0 !== h1) {
          reach = d0 + ((d1 - d0) * (y - h0)) / (h1 - h0)
          break
        }
      }
      if (y > GOAL_HEIGHT && reach === 0) continue
      // Above the crossbar (veil), the side starts where the net rises past this height.
      let start = 0
      if (y > GOAL_HEIGHT) {
        const [d0, h0] = profile[0]
        const [d1, h1] = profile[1]
        start = d0 + ((d1 - d0) * (y - h0)) / (h1 - h0)
      }
      if (reach > start) line([start, y, z], [reach, y, z])
    }
  }

  return { frame: frame.build(), supports: supports.build(), net: net.build(), netLines: new Float32Array(lines) }
}
