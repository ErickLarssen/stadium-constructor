// The goals (phase 13): posts, crossbar, net supports and the net, made by code.
// Pure functions: no React, no three.js.
//
// One goal is built in its own frame: the goal line at x = 0, the net behind it (x > 0, away
// from the field), z across the mouth, y up. The scene puts one at each end of the field.
//
// Net styles: where the net is tied (seen from the side, x = depth behind the goal line):
//   box  = tied along the crossbar, along two steel frames at the sides (a flat top going back
//          from the crossbar, then a back sloping down) and pegged to the ground at the back
//   veil = "véu de noiva": tied along the crossbar, thrown over a high bar behind the goal
//          (held by two poles) and pegged to the ground far back; the sides are free at the top
//
// THE NET HANGS BY PHYSICS (simulateNet): it is a grid of knots joined by threads every
// NET_MESH. Threads cannot stretch, but they can go slack (each one is a bit longer than the
// straight distance: NET_SLACK). Gravity pulls every knot that is not tied down until the
// net settles, so it sags between its supports like a real net. Knots never go through the
// ground nor in front of the goal line.

import { type MeshData, type PlanPoint, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { GoalNetStyle } from './spec'

/** Official goal mouth (inside of the posts) and its height. */
export const GOAL_WIDTH = 7.32
export const GOAL_HEIGHT = 2.44
/** Diameter of the posts and the crossbar (official maximum: 12 cm). */
export const POST_SIZE = 0.12
/** Diameter of the net supports. */
export const SUPPORT_SIZE = 0.05
/** Size of one mesh hole of the net (distance between two knots). */
export const NET_MESH = 0.15
/** How much longer each thread is than the straight distance between its knots (the net hangs loose). */
export const NET_SLACK: Record<GoalNetStyle, number> = { box: 1.04, veil: 1.08 }
/** Veil: the high bar behind the goal (depth, height) and where the net reaches the ground. */
export const VEIL_BAR: PlanPoint = [1, 3]
export const VEIL_DEPTH = 2.5
/** Box: where the flat top ends, and where the back reaches the ground. */
export const BOX_TOP_DEPTH = 1.5
export const BOX_DEPTH = 2
/** Gravity (m/s²). */
export const GRAVITY = 9.81

const HALF = GOAL_WIDTH / 2 + POST_SIZE / 2 // middle of each post
/** The net is tied just behind the posts and the crossbar, and never comes in front of them. */
const NET_FRONT = POST_SIZE / 2 + 0.01
const SIDES = 12 // sides of a round tube

/** The net seen from the side, where it is tied: from the crossbar back to the ground. */
export function netProfile(style: GoalNetStyle): PlanPoint[] {
  if (style === 'box') {
    return [
      [NET_FRONT, GOAL_HEIGHT],
      [BOX_TOP_DEPTH, GOAL_HEIGHT],
      [BOX_DEPTH, 0],
    ]
  }
  // Up to the bar, then a quarter ellipse down to the ground (only the starting shape: gravity decides the rest).
  const points: PlanPoint[] = [[NET_FRONT, GOAL_HEIGHT]]
  const steps = 8
  for (let k = 0; k <= steps; k++) {
    const a = ((Math.PI / 2) * k) / steps
    points.push([VEIL_BAR[0] + (VEIL_DEPTH - VEIL_BAR[0]) * Math.sin(a), VEIL_BAR[1] * Math.cos(a)])
  }
  return points
}

/** A round tube from `a` to `b` (sides and both ends). */
export function tube(out: TriangleBuilder, a: Vec3, b: Vec3, diameter: number) {
  const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const length = Math.hypot(u[0], u[1], u[2])
  if (length < 1e-6) return
  const unit: Vec3 = [u[0] / length, u[1] / length, u[2] / length]
  const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
  const norm = (p: Vec3): Vec3 => {
    const l = Math.hypot(p[0], p[1], p[2])
    return [p[0] / l, p[1] / l, p[2] / l]
  }
  const p = norm(cross(unit, Math.abs(unit[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  const q = cross(unit, p)
  const r = diameter / 2
  const around = (k: number): Vec3 => {
    const angle = (2 * Math.PI * k) / SIDES
    return [p[0] * Math.cos(angle) + q[0] * Math.sin(angle), p[1] * Math.cos(angle) + q[1] * Math.sin(angle), p[2] * Math.cos(angle) + q[2] * Math.sin(angle)]
  }
  const at = (o: Vec3, d: Vec3): Vec3 => [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r]
  for (let k = 0; k < SIDES; k++) {
    const d0 = around(k)
    const d1 = around(k + 1)
    const mid = around(k + 0.5)
    out.quad(at(a, d0), at(a, d1), at(b, d1), at(b, d0), mid)
    out.triangle(a, at(a, d0), at(a, d1), [-unit[0], -unit[1], -unit[2]])
    out.triangle(b, at(b, d0), at(b, d1), unit)
  }
}

/** The profile cut into knots about NET_MESH apart, keeping its corners. */
function resample(profile: readonly PlanPoint[]): PlanPoint[] {
  const points: PlanPoint[] = [profile[0]]
  for (let i = 1; i < profile.length; i++) {
    const [d0, h0] = profile[i - 1]
    const [d1, h1] = profile[i]
    const parts = Math.max(1, Math.round(Math.hypot(d1 - d0, h1 - h0) / NET_MESH))
    for (let k = 1; k <= parts; k++) points.push([d0 + ((d1 - d0) * k) / parts, h0 + ((h1 - h0) * k) / parts])
  }
  return points
}

/** The net as knots and threads, before and after it settles. */
interface Cloth {
  positions: Float64Array
  pinned: Uint8Array
  threads: number[] // pairs of knot indices
  /** Grids of knot indices, to draw the surface: main panel, left side, right side. */
  grids: number[][][]
}

/** Lays the net out on its supports (not settled yet). */
function layOutNet(style: GoalNetStyle): Cloth {
  const profile = resample(netProfile(style))
  const knots: Vec3[] = []
  const pins: boolean[] = []
  const add = (p: Vec3, pin: boolean) => {
    knots.push(p)
    pins.push(pin)
    return knots.length - 1
  }
  // Rows of the profile where the net is tied all across: the crossbar, the back corner of the box
  // frame or the veil bar, and the ground at the back.
  const isTiedRow = (j: number) => {
    const [d, h] = profile[j]
    if (j === 0 || j === profile.length - 1) return true
    if (style === 'box') return Math.abs(d - BOX_TOP_DEPTH) < 1e-9 && Math.abs(h - GOAL_HEIGHT) < 1e-9
    return Math.abs(d - VEIL_BAR[0]) < 1e-9 && Math.abs(h - VEIL_BAR[1]) < 1e-9
  }

  // Main panel: across the mouth (i) and along the profile (j).
  const across = Math.round((2 * HALF) / NET_MESH)
  const main: number[][] = []
  for (let i = 0; i <= across; i++) {
    const z = -HALF + (2 * HALF * i) / across
    const edge = i === 0 || i === across
    main.push(profile.map(([d, h], j) => add([d, h, z], isTiedRow(j) || (style === 'box' && edge))))
  }

  // Side panels: under each edge of the main panel, a column of knots down to the ground at
  // every knot of the profile. Laced to the post (first column) and pegged to the ground (last row).
  const top = Math.max(...profile.map((p) => p[1]))
  const down = Math.max(2, Math.round(top / NET_MESH))
  const sides = [0, across].map((i) => {
    const z = -HALF + (2 * HALF * i) / across
    const grid: number[][] = []
    profile.forEach(([d, h], j) => {
      const column = [main[i][j]]
      for (let k = 1; k <= down; k++) {
        const y = h * (1 - k / down)
        column.push(add([d, y, z], j === 0 || k === down))
      }
      grid.push(column)
    })
    return grid
  })

  // Threads between neighbouring knots of each grid (no duplicates on the shared edge: the
  // side columns start at the main panel's edge knot, and only go down).
  const threads: number[] = []
  const link = (grid: number[][], skipFirstAlong: boolean) => {
    for (let a = 0; a < grid.length; a++) {
      for (let b = 0; b < grid[a].length; b++) {
        if (a + 1 < grid.length && !(skipFirstAlong && b === 0)) threads.push(grid[a][b], grid[a + 1][b])
        if (b + 1 < grid[a].length) threads.push(grid[a][b], grid[a][b + 1])
      }
    }
  }
  link(main, false)
  for (const grid of sides) link(grid, true)

  const positions = new Float64Array(knots.length * 3)
  knots.forEach((p, i) => positions.set(p, i * 3))
  return { positions, pinned: Uint8Array.from(pins, (p) => (p ? 1 : 0)), threads, grids: [main, ...sides] }
}

/**
 * Lets gravity settle the net ("Verlet" integration: each knot keeps moving as it was, plus
 * gravity, with a little air damping; then every thread too long is pulled back to its length).
 */
function simulateNet(cloth: Cloth, style: GoalNetStyle) {
  const { positions: pos, pinned, threads } = cloth
  const previous = Float64Array.from(pos)
  const rest = new Float64Array(threads.length / 2)
  for (let t = 0; t < rest.length; t++) {
    const a = threads[2 * t] * 3
    const b = threads[2 * t + 1] * 3
    rest[t] = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]) * NET_SLACK[style]
  }
  const dt = 1 / 60
  const fall = GRAVITY * dt * dt
  const DAMPING = 0.96
  const STEPS = 150 // 2.5 seconds of gravity: the net is at rest
  const ITERATIONS = 8
  for (let step = 0; step < STEPS; step++) {
    for (let i = 0; i < pinned.length; i++) {
      if (pinned[i]) continue
      const o = i * 3
      for (let axis = 0; axis < 3; axis++) {
        const velocity = (pos[o + axis] - previous[o + axis]) * DAMPING
        previous[o + axis] = pos[o + axis]
        pos[o + axis] += velocity
      }
      pos[o + 1] -= fall
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (let t = 0; t < rest.length; t++) {
        const ia = threads[2 * t]
        const ib = threads[2 * t + 1]
        const a = ia * 3
        const b = ib * 3
        const dx = pos[b] - pos[a]
        const dy = pos[b + 1] - pos[a + 1]
        const dz = pos[b + 2] - pos[a + 2]
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz) // (Math.hypot is much slower here)
        // A thread only pulls when it is taut: a slack thread does nothing (it is a thread, not a spring).
        if (length <= rest[t] || length === 0) continue
        const pa = pinned[ia] ? 0 : pinned[ib] ? 1 : 0.5
        const pb = pinned[ib] ? 0 : pinned[ia] ? 1 : 0.5
        const k = (length - rest[t]) / length
        pos[a] += dx * k * pa
        pos[a + 1] += dy * k * pa
        pos[a + 2] += dz * k * pa
        pos[b] -= dx * k * pb
        pos[b + 1] -= dy * k * pb
        pos[b + 2] -= dz * k * pb
      }
      // The ground and the goal line: the net lies on the grass and never comes in front of the goal.
      for (let i = 0; i < pinned.length; i++) {
        if (pinned[i]) continue
        const o = i * 3
        if (pos[o + 1] < 0.01) pos[o + 1] = 0.01
        if (pos[o] < NET_FRONT) pos[o] = NET_FRONT
      }
    }
  }
}

export interface GoalParts {
  /** Posts and crossbar (white). */
  frame: MeshData
  /** Net supports (grey steel). */
  supports: MeshData
  /** The net surface (see-through; drawn from both sides). */
  net: MeshData
  /** The threads of the net: pairs of points, one line each (x, y, z, x, y, z, ...). */
  netLines: Float32Array
}

const cache = new Map<GoalNetStyle, GoalParts>()

/** One goal in its own frame (goal line at x = 0, net toward +x). Settled once per style. */
export function buildGoal(style: GoalNetStyle): GoalParts {
  const cached = cache.get(style)
  if (cached) return cached
  const frame = new TriangleBuilder()
  const supports = new TriangleBuilder()

  // Posts and crossbar (round, like real ones).
  const top = GOAL_HEIGHT + POST_SIZE / 2
  tube(frame, [0, 0, -HALF], [0, top + POST_SIZE / 2, -HALF], POST_SIZE)
  tube(frame, [0, 0, HALF], [0, top + POST_SIZE / 2, HALF], POST_SIZE)
  tube(frame, [0, top, -HALF - POST_SIZE / 2], [0, top, HALF + POST_SIZE / 2], POST_SIZE)

  // Supports.
  const profile = netProfile(style)
  const back = profile[profile.length - 1][0]
  if (style === 'box') {
    for (const z of [-HALF, HALF]) {
      tube(supports, [0, GOAL_HEIGHT, z], [BOX_TOP_DEPTH, GOAL_HEIGHT, z], SUPPORT_SIZE)
      tube(supports, [BOX_TOP_DEPTH, GOAL_HEIGHT, z], [BOX_DEPTH, 0, z], SUPPORT_SIZE)
    }
    tube(supports, [BOX_TOP_DEPTH, GOAL_HEIGHT, -HALF], [BOX_TOP_DEPTH, GOAL_HEIGHT, HALF], SUPPORT_SIZE)
  } else {
    // Two poles hold the high bar, a little wider than the goal.
    const wide = HALF + 0.3
    for (const z of [-wide, wide]) tube(supports, [VEIL_BAR[0], 0, z], [VEIL_BAR[0], VEIL_BAR[1], z], SUPPORT_SIZE * 1.5)
    tube(supports, [VEIL_BAR[0], VEIL_BAR[1], -wide], [VEIL_BAR[0], VEIL_BAR[1], wide], SUPPORT_SIZE * 1.5)
  }
  tube(supports, [back, 0.03, -HALF], [back, 0.03, HALF], SUPPORT_SIZE) // ground bar at the back

  // The net: laid out on its supports, then settled by gravity.
  const cloth = layOutNet(style)
  simulateNet(cloth, style)
  const pos = cloth.positions
  const knot = (i: number): Vec3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
  const net = new TriangleBuilder()
  const face = (a: Vec3, b: Vec3, c: Vec3) => {
    const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const size = Math.hypot(n[0], n[1], n[2])
    // Skip crumpled bits with almost no area (e.g. net lying flat on the grass): nothing to see.
    if (size < 1e-4) return
    net.triangle(a, b, c, [n[0] / size, n[1] / size, n[2] / size])
  }
  for (const grid of cloth.grids) {
    for (let a = 0; a + 1 < grid.length; a++) {
      for (let b = 0; b + 1 < grid[a].length; b++) {
        const p00 = knot(grid[a][b])
        const p10 = knot(grid[a + 1][b])
        const p11 = knot(grid[a + 1][b + 1])
        const p01 = knot(grid[a][b + 1])
        face(p00, p10, p11)
        face(p00, p11, p01)
      }
    }
  }
  const netLines = new Float32Array(cloth.threads.length * 3)
  cloth.threads.forEach((index, i) => netLines.set(knot(index), i * 3))

  const parts = { frame: frame.build(), supports: supports.build(), net: net.build(), netLines }
  cache.set(style, parts)
  return parts
}
