// Helical ramps (rampas helicoidais, phase 14, step 4): the outside exits of the stadium. At
// each of the four outer corners (exitAnchors), a concrete
// ramp winds up around a column from the ground to the top of the stand there, and a bridge
// joins its top to the back of the stand. Pure functions: no React, no three.js.
//
//   seen from above                    seen from the side
//          ___                          ┌──────────┐ <- top: bridge to the stand
//        /  _  \   ramp (4 m wide)      │ ╲      ╱ │
//   ───┐|  (o)  |  winds around the     │  ╲____╱  │  the ramp climbs 1 m every 12 m
//      ┘ \_____/   column (o)           │ ╱      ╲ │  (8.3%, the accessible slope)
//   stand    bridge                     ┴──────────┴ ground
//
// The ramp is built in short straight pieces (blocks): slab, a low wall on both edges.

import { type MeshData, TriangleBuilder, block, type Vec3 } from './meshBuilder'
import { exitAnchors, TOWER_GAP, type ExitAnchor } from './exitAnchors'
import type { StadiumSpec } from './spec'

/** Inner and outer radius of the ramp, slope (rise / run, on its middle line). */
export const RAMP_INNER_RADIUS = 4
export const RAMP_OUTER_RADIUS = 8
export const RAMP_SLOPE = 1 / 12
const MIDDLE_RADIUS = (RAMP_INNER_RADIUS + RAMP_OUTER_RADIUS) / 2
const SLAB = 0.25
const WALL = 0.2
const WALL_HEIGHT = 1.1
const COLUMN_RADIUS = 1.2
const BRIDGE_WIDTH = 3
/** Straight pieces per turn. */
export const RAMP_SEGMENTS = 32

/** How many turns a ramp makes to climb `height`. */
export function rampTurns(height: number): number {
  return height / (2 * Math.PI * MIDDLE_RADIUS * RAMP_SLOPE)
}

/** Center of the ramp of an anchor (world x, z): outside the stand, at TOWER_GAP from it. */
export function rampCenter(anchor: ExitAnchor): [number, number] {
  const out = anchor.reach + TOWER_GAP + RAMP_OUTER_RADIUS
  return [anchor.x + anchor.ux * out, anchor.z + anchor.uz * out]
}

function writeRamp(anchor: ExitAnchor, out: TriangleBuilder) {
  const [cx, cz] = rampCenter(anchor)
  const height = anchor.height
  // It ends facing the stand (toward -u), so the bridge is straight.
  const end = Math.atan2(-anchor.uz, -anchor.ux)
  const total = rampTurns(height) * 2 * Math.PI
  const start = end - total
  const pieces = Math.max(1, Math.ceil((total / (2 * Math.PI)) * RAMP_SEGMENTS))
  const at = (r: number, angle: number, y: number): Vec3 => [cx + r * Math.cos(angle), y, cz + r * Math.sin(angle)]
  // A ring piece between two angles, from radius r0 to r1, with its bottom and top following the ramp.
  const piece = (r0: number, r1: number, a0: number, a1: number, y0: (a: number) => number, y1: (a: number) => number) =>
    block(out, [at(r0, a0, y0(a0)), at(r1, a0, y0(a0)), at(r1, a1, y0(a1)), at(r0, a1, y0(a1)), at(r0, a0, y1(a0)), at(r1, a0, y1(a0)), at(r1, a1, y1(a1)), at(r0, a1, y1(a1))])
  // The slab starts on the ground (its top one slab above it) and ends level with the stand.
  const top = (a: number) => SLAB + ((a - start) / total) * (height - SLAB)
  const bottom = (a: number) => top(a) - SLAB
  const wallTop = (a: number) => top(a) + WALL_HEIGHT
  // Leave the outer wall open where the bridge starts.
  const opening = BRIDGE_WIDTH / 2 / RAMP_OUTER_RADIUS
  for (let i = 0; i < pieces; i++) {
    const a0 = start + (total * i) / pieces
    const a1 = start + (total * (i + 1)) / pieces
    piece(RAMP_INNER_RADIUS, RAMP_OUTER_RADIUS, a0, a1, bottom, top)
    piece(RAMP_INNER_RADIUS, RAMP_INNER_RADIUS + WALL, a0, a1, top, wallTop)
    if (end - a1 > opening) piece(RAMP_OUTER_RADIUS - WALL, RAMP_OUTER_RADIUS, a0, a1, top, wallTop)
  }
  // The column in the middle (a ring of straight pieces), up to the wall on the top turn.
  for (let i = 0; i < RAMP_SEGMENTS; i++) {
    const a0 = (2 * Math.PI * i) / RAMP_SEGMENTS
    const a1 = (2 * Math.PI * (i + 1)) / RAMP_SEGMENTS
    piece(0.01, COLUMN_RADIUS, a0, a1, () => 0, () => height + WALL_HEIGHT)
  }
  // Bridge from the outer edge of the top of the ramp to the back of the stand.
  const [ux, uz] = [anchor.ux, anchor.uz]
  const [tx, tz] = [-uz, ux]
  const near = RAMP_OUTER_RADIUS + TOWER_GAP + anchor.reach
  const far = RAMP_OUTER_RADIUS - WALL
  const p = (d: number, s: number, y: number): Vec3 => [cx - ux * d + tx * s, y, cz - uz * d + tz * s]
  const w = BRIDGE_WIDTH / 2
  block(out, [p(far, -w, height - SLAB), p(near, -w, height - SLAB), p(near, w, height - SLAB), p(far, w, height - SLAB), p(far, -w, height), p(near, -w, height), p(near, w, height), p(far, w, height)])
  for (const s of [-w, w - WALL]) {
    block(out, [p(far, s, height), p(near, s, height), p(near, s + WALL, height), p(far, s + WALL, height), p(far, s, height + WALL_HEIGHT), p(near, s, height + WALL_HEIGHT), p(near, s + WALL, height + WALL_HEIGHT), p(far, s + WALL, height + WALL_HEIGHT)])
  }
}

/** The helical ramps of the whole stadium, in world coordinates (none unless spec.exits is 'ramps'). */
export function buildExitRamps(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'exits'> & Partial<Pick<StadiumSpec, 'facade'>>): MeshData {
  const out = new TriangleBuilder()
  if (spec.exits === 'ramps') for (const anchor of exitAnchors(spec)) writeRamp(anchor, out)
  return out.build()
}
