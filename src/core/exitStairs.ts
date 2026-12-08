// Outside stairs (escadas externas, phase 14, step 3): a stair tower at each of the four outer
// corners of the stadium, from the ground up to the top of the stand there, with a short bridge
// to the back of the stand. Pure functions: no React, no three.js.
//
//   seen from above (one corner)                 seen from the side of the tower
//                                                       ┌──┐ <- top landing + bridge
//        stand  ╲   bridge                        ____/│  │
//                ╲ ┌─┐                           │ ╲   │  │  flights go back and forth
//                 ╲│ │┌──────────────┐           │  ╲__│  │  (zigzag), a landing at each end
//                  ╲ └┤ ← ← ← ← ← ← ├┐          │ __/ │  │
//                   ╲ │ → → → → → → ││          │/    │  │
//                    ╲└──────────────┘┘         ─┴─────┴──┴─ ground
//
// The tower stands just outside the outermost stand of each corner, turned square to the
// diagonal of the stadium (or in the empty corner of a stadium without corner sections). Every
// piece is a box: one instance matrix each, drawn with InstancedMesh (unit box).

import { isSectionBuilt, resolvePlanLayout, tierSectionPlan } from './sectionPlan'
import { placementBoxWall } from './boxWall'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierBackEdge, tierTopHeight, tierAt } from './tierLayout'

/** Steps per flight, their going (depth) and the tallest step allowed. */
export const FLIGHT_STEPS = 12
export const STEP_GOING = 0.3
export const MAX_EXIT_STEP_RISE = 0.18
/** Width of one flight, depth of the landings, and the gap between the stand and the tower. */
export const FLIGHT_WIDTH = 1.5
export const LANDING_DEPTH = 1.5
export const TOWER_GAP = 1.5
/** Thickness of the stair slab and landings, side of the columns, height of the railings. */
const SLAB = 0.2
const COLUMN = 0.4
const RAIL_HEIGHT = 1
const BAR = 0.05
/** A tower is only built where the stand is at least this tall. */
export const MIN_TOWER_HEIGHT = 3

const FLIGHT_LENGTH = FLIGHT_STEPS * STEP_GOING

/** Where a tower goes: the outer point of the stand at one corner (world), the outward direction, the height to climb. */
export interface ExitAnchor {
  x: number
  z: number
  /** Unit vector, outward (away from the stadium). */
  ux: number
  uz: number
  height: number
}

/** Number of flights to climb `height` with steps no taller than MAX_EXIT_STEP_RISE. */
export function flightCount(height: number): number {
  return Math.max(1, Math.ceil(height / (FLIGHT_STEPS * MAX_EXIT_STEP_RISE) - 1e-9))
}

/** Outer footprint of a tower: length (square to the diagonal) and depth (along it). */
export function towerFootprint(): { length: number; depth: number } {
  return { length: FLIGHT_LENGTH + 2 * LANDING_DEPTH, depth: 2 * FLIGHT_WIDTH }
}

/**
 * The four corners where the towers go. In each quarter of the stadium the outline of every
 * built section is taken at the back of its tier: with a corner section there, the tower goes
 * outside its farthest point along the diagonal; without one (rectangular stadium, open
 * corner), it goes in the empty corner between the two sides.
 */
export function exitAnchors(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>, minHeight = MIN_TOWER_HEIGHT): ExitAnchor[] {
  const layout = resolvePlanLayout(spec)
  const { field } = spec
  const anchors: ExitAnchor[] = []
  const tiers = resolveTiers(spec.tiers)
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    const size = Math.hypot(field.length, field.width)
    const diag = [(sx * field.length) / size, (sz * field.width) / size]
    let best: { x: number; z: number; dot: number; height: number } | undefined
    let maxX = 0
    let maxZ = 0
    let boxHeight = 0
    let corner = false
    for (const resolvedTier of tiers) {
      for (const section of resolvedTier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const tier = tierAt(resolvedTier, section.placement)
        // A "paredão de camarotes" (phase 26): the side ends behind it and goes up to its top.
        const wall = section.boxWall ? placementBoxWall(tiers, section.placement, layout) : undefined
        const height = Math.max(tierTopHeight(tier), wall?.top ?? 0)
        const transform = sectionTransform(section.placement, field)
        const points = tierSectionPlan(section.placement, tier, layout, field)
          .path(Math.max(tierBackEdge(tier), wall?.to ?? 0))
          .map(([px, pz]) => applyTransform(transform, [px, 0, pz]))
          .filter(([x, , z]) => x * sx > 1e-6 && z * sz > 1e-6)
        if (points.length === 0) continue
        const isCorner = section.placement.kind === 'corner'
        corner ||= isCorner
        for (const [x, , z] of points) {
          maxX = Math.max(maxX, x * sx)
          maxZ = Math.max(maxZ, z * sz)
          boxHeight = Math.max(boxHeight, height)
          if (!isCorner) continue
          const dot = x * diag[0] + z * diag[1]
          if (!best || dot > best.dot + 1e-6 || (Math.abs(dot - best.dot) <= 1e-6 && height > best.height)) best = { x, z, dot, height }
        }
      }
    }
    if (corner && best) {
      if (best.height >= minHeight) anchors.push({ x: best.x, z: best.z, ux: diag[0], uz: diag[1], height: best.height })
    } else if (maxX > 0 && maxZ > 0 && boxHeight >= minHeight) {
      // No corner stand: the empty corner between the two sides.
      anchors.push({ x: sx * maxX, z: sz * maxZ, ux: diag[0], uz: diag[1], height: boxHeight })
    }
  }
  return anchors
}

export interface StairTowers {
  /** Steps, landings, bridges, columns and the middle wall (concrete). */
  concrete: Float32Array
  /** Railings (metal). */
  rails: Float32Array
}

/**
 * The tower of one anchor. Local frame of the tower: a = along it (square to the diagonal),
 * b = outward from its inner face (b = 0, facing the stand), y = up. Flight i climbs from
 * i·rise to (i+1)·rise; even flights go toward +a in the inner lane, odd ones back toward -a
 * in the outer lane; a landing at each end joins them.
 */
function writeTower(anchor: ExitAnchor, concrete: number[], rails: number[]) {
  const { ux, uz } = anchor
  const t = [-uz, ux] // along the tower
  const origin = [anchor.x + ux * TOWER_GAP, anchor.z + uz * TOWER_GAP]
  const world = (a: number, y: number, b: number): [number, number, number] => [
    origin[0] + t[0] * a + ux * b,
    y,
    origin[1] + t[1] * a + uz * b,
  ]
  // A box from (a0, y0, b0) to (a1, y1, b1) in the tower frame.
  const box = (out: number[], a0: number, a1: number, y0: number, y1: number, b0: number, b1: number) => {
    const [cx, cy, cz] = world((a0 + a1) / 2, (y0 + y1) / 2, (b0 + b1) / 2)
    const la = a1 - a0
    const lb = b1 - b0
    out.push(t[0] * la, 0, t[1] * la, 0, 0, y1 - y0, 0, 0, ux * lb, 0, uz * lb, 0, cx, cy, cz, 1)
  }
  // A bar between two points of the tower frame (it may slope), BAR thick.
  const bar = (p: [number, number, number], q: [number, number, number]) => {
    const [px, py, pz] = world(...p)
    const [qx, qy, qz] = world(...q)
    rails.push(qx - px, qy - py, qz - pz, 0, 0, BAR, 0, 0, ux * BAR, 0, uz * BAR, 0, (px + qx) / 2, (py + qy) / 2, (pz + qz) / 2, 1)
  }

  const height = anchor.height
  const flights = flightCount(height)
  const rise = height / flights
  const step = rise / FLIGHT_STEPS
  const half = FLIGHT_LENGTH / 2
  const end = half + LANDING_DEPTH
  const width = 2 * FLIGHT_WIDTH
  for (let i = 0; i < flights; i++) {
    const base = i * rise
    const forward = i % 2 === 0
    const [b0, b1] = forward ? [0, FLIGHT_WIDTH] : [FLIGHT_WIDTH, width]
    for (let j = 0; j < FLIGHT_STEPS; j++) {
      // Step j of the flight: a block under its tread (a sawtooth slab, seen from below).
      const a0 = forward ? -half + j * STEP_GOING : half - (j + 1) * STEP_GOING
      const top = base + (j + 1) * step
      box(concrete, a0, a0 + STEP_GOING, Math.max(0, top - step - SLAB), top, b0, b1)
    }
    // Landing at the end of the flight, across both lanes.
    const top = base + rise
    const [l0, l1] = forward ? [half, end] : [-end, -half]
    box(concrete, l0, l1, top - SLAB, top, 0, width)
    // Handrail on the outer edge of the flight, sloping with it.
    const edge = forward ? BAR / 2 : width - BAR / 2
    const from = forward ? -half : half
    const to = forward ? half : -half
    bar([from, base + RAIL_HEIGHT, edge], [to, top + RAIL_HEIGHT, edge])
    // Railing across the far end of the landing.
    const far = forward ? end - BAR / 2 : -end + BAR / 2
    bar([far, top + RAIL_HEIGHT, 0], [far, top + RAIL_HEIGHT, width])
  }
  // The first flight starts on a short landing at the ground (the one at -a).
  box(concrete, -end, -half, 0, SLAB, 0, FLIGHT_WIDTH)
  // Middle wall between the two lanes, and a column at each corner.
  box(concrete, -half, half, 0, height + RAIL_HEIGHT, FLIGHT_WIDTH - 0.1, FLIGHT_WIDTH + 0.1)
  for (const a of [-end, end - COLUMN]) {
    for (const b of [0, width - COLUMN]) box(concrete, a, a + COLUMN, 0, height + RAIL_HEIGHT, b, b + COLUMN)
  }
  // Bridge from the top landing to the back of the stand.
  const lastForward = (flights - 1) % 2 === 0
  const [g0, g1] = lastForward ? [half, end] : [-end, -half]
  box(concrete, g0, g1, height - SLAB, height, -TOWER_GAP, 0)
  for (const a of [g0 + BAR / 2, g1 - BAR / 2]) bar([a, height + RAIL_HEIGHT, -TOWER_GAP], [a, height + RAIL_HEIGHT, 0])
}

/** The stair towers of the whole stadium, in world coordinates (none unless spec.exits is 'stairs'). */
export function buildStairTowers(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'exits'>): StairTowers {
  const concrete: number[] = []
  const rails: number[] = []
  if (spec.exits === 'stairs') for (const anchor of exitAnchors(spec)) writeTower(anchor, concrete, rails)
  return { concrete: new Float32Array(concrete), rails: new Float32Array(rails) }
}
