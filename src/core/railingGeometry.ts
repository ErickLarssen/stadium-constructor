// Railings at the front of the stands (phase 27, step 2): glass, metal or concrete.
// Pure functions: no React, no three.js.
//
// The railing runs along the front edge of a section (its plan path at the tier's setback), standing
// on the floor of the first row. It is drawn in the local frame of the section, like the stand.
// Where the dressing-room tunnel opens in the front rows, the railing stops (the players go through).

import { type MeshData, pathCaps, pathSurface, type PlanPath, polylineLength, type ProfilePoint, subPath, TriangleBuilder } from './meshBuilder'
import type { RailingStyle } from './spec'
import { buildStepProfile, type StandCut, type StepTier } from './standGeometry'

/** REFERENCIAS.md §1 "Guarda-corpo": 0.80 m when it stands up to 0.53 m in front of fixed seats (Green Guide 11.4). */
export const RAILING_HEIGHT = 0.8
/** Distance between two posts of a metal railing. Not from REFERENCIAS.md: a look, not a rule. */
export const POST_SPACING = 1.5
/** Thickness of a concrete railing (a low wall). Not from REFERENCIAS.md: a look, not a rule. */
export const CONCRETE_RAILING_THICKNESS = 0.15
/** Side of the square rails and posts of the metal parts. */
export const RAIL_SIZE = 0.05
/** Height of the middle rail of a metal railing, above the floor. */
const MIDDLE_RAIL = 0.4
/** Floats per post matrix (4 × 4, column-major, like the seats). */
export const POST_MATRIX_SIZE = 16

export interface RailingParts {
  /** Glass panel (glass) or the low wall (concrete); empty for metal. */
  panel: MeshData
  /** Metal rails (glass: the handrail on top; metal: handrail and middle rail); empty for concrete. */
  rails: MeshData
  /** Metal posts (metal only): a unit box scaled and moved by each matrix. */
  posts: Float32Array
}

/** A box swept along the path: from d0 to d1 (distance from the field line), from y0 to y1. */
function sweptBox(out: TriangleBuilder, path: PlanPath, d0: number, d1: number, y0: number, y1: number) {
  pathSurface(out, path, [d0, y0], [d0, y1], [-1, 0])
  pathSurface(out, path, [d1, y0], [d1, y1], [1, 0])
  pathSurface(out, path, [d0, y1], [d1, y1], [0, 1])
  pathSurface(out, path, [d0, y0], [d1, y0], [0, -1])
  const outline: ProfilePoint[] = [
    [d0, y0],
    [d1, y0],
    [d1, y1],
    [d0, y1],
  ]
  pathCaps(out, path, outline)
}

/**
 * The stretches of the front edge the railing covers: the whole path, or the path without the
 * opening of the tunnel when its trench cuts the first row.
 */
export function railingStretches(path: PlanPath, front: number, tunnel?: StandCut): PlanPath[] {
  if (!tunnel || front >= tunnel.to) return [path]
  const length = polylineLength(path(front))
  const hole = tunnel.holes(front)[0]
  if (hole === undefined || length <= 0) return [path]
  const half = tunnel.halfWidth / length
  const a = Math.max(0, hole - half)
  const b = Math.min(1, hole + half)
  const stretches: PlanPath[] = []
  if (a > 1e-6) stretches.push(subPath(path, () => 0, () => a, front))
  if (b < 1 - 1e-6) stretches.push(subPath(path, () => b, () => 1, front))
  return stretches
}

/** Matrices of the posts of one stretch: one at each end and about every POST_SPACING in between. */
function postMatrices(path: PlanPath, d: number, floor: number): number[] {
  const points = path(d)
  const length = polylineLength(points)
  const count = Math.max(1, Math.round(length / POST_SPACING))
  const out: number[] = []
  for (let k = 0; k <= count; k++) {
    // Walk to the k-th post along the polyline.
    let target = (length * k) / count
    let i = 1
    while (i < points.length - 1 && target > Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])) {
      target -= Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
      i++
    }
    const [ax, az] = points[i - 1]
    const [bx, bz] = points[i]
    const segment = Math.hypot(bx - ax, bz - az) || 1
    const t = Math.min(1, target / segment)
    const x = ax + (bx - ax) * t
    const z = az + (bz - az) * t
    // A square post: no turn needed. Scale (RAIL_SIZE, RAILING_HEIGHT, RAIL_SIZE), then move.
    out.push(RAIL_SIZE, 0, 0, 0, 0, RAILING_HEIGHT, 0, 0, 0, 0, RAIL_SIZE, 0, x, floor + RAILING_HEIGHT / 2, z, 1)
  }
  return out
}

/**
 * The railing of one section (local frame). `tier` must be resolved (absolute setback and heights);
 * `path` is the section's plan path; `tunnel`, the tunnel cut of the section, if any.
 */
export function buildRailingParts(style: RailingStyle, tier: StepTier, path: PlanPath, tunnel?: StandCut): RailingParts {
  const panel = new TriangleBuilder()
  const rails = new TriangleBuilder()
  const posts: number[] = []
  const first = buildStepProfile(tier)[0]
  if (first) {
    const front = tier.setback
    const floor = first.y
    const top = floor + RAILING_HEIGHT
    for (const stretch of railingStretches(path, front, tunnel)) {
      if (style === 'concrete') {
        sweptBox(panel, stretch, front, front + CONCRETE_RAILING_THICKNESS, floor, top)
        continue
      }
      // The metal parts sit a little behind the front edge, the rail centered on d.
      const d = front + RAIL_SIZE
      sweptBox(rails, stretch, d - RAIL_SIZE / 2, d + RAIL_SIZE / 2, top - RAIL_SIZE, top)
      if (style === 'glass') {
        sweptBox(panel, stretch, d - 0.01, d + 0.01, floor, top - RAIL_SIZE)
      } else {
        sweptBox(rails, stretch, d - RAIL_SIZE / 4, d + RAIL_SIZE / 4, floor + MIDDLE_RAIL - RAIL_SIZE / 4, floor + MIDDLE_RAIL + RAIL_SIZE / 4)
        posts.push(...postMatrices(stretch, d, floor))
      }
    }
  }
  return { panel: panel.build(), rails: rails.build(), posts: new Float32Array(posts) }
}
