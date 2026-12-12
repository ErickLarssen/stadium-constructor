// Exposed roof structure (phase 12, step 2): the steel that holds the roof, drawn on top of
// the roof styles of roofGeometry.ts. Pure functions: no React, no three.js.
//
//   truss = a steel truss UNDER the roof every TRUSS_SPACING along the front edge, from the
//           front of the roof to the back wall (deeper at the back, where it is held)
//   masts = masts behind the back wall, MAST_ABOVE higher than the roof, with steel cables
//           holding the front and the middle of the roof, and a back-stay down to the ground
//
// In one roof piece every truss (or mast) is the same, so it is built ONCE as a "unit" in a
// side-view frame (x = meters outward, y = height, z = across, thin) and repeated with one
// matrix per copy: the scene draws them with an InstancedMesh (one draw call per piece).
//
// Unit frames:
//   truss: x = 0 at the front edge of the roof (dFront)
//   mast:  x = 0 at the back of the roof (dBack + BACK_WALL_THICKNESS)

import { block, type MeshData, type PlanPath, type PlanPoint, pointAtFraction, polylineLength, TriangleBuilder, type Vec3 } from './meshBuilder'
import { BACK_WALL_THICKNESS, type RoofSpan, roofThickness, roofTopHeight, roofUnderside } from './roofGeometry'
import type { RoofLook } from './catalog/roofs'
import type { Roof } from './spec'

export type RoofStructureKind = NonNullable<Roof['structure']>

/** Distance between two trusses (same as the membrane ribs, so they line up). */
export const TRUSS_SPACING = 8
/** Depth of a truss at the back (where it is held) and at the front tip. */
export const TRUSS_DEPTH_BACK = 2
export const TRUSS_DEPTH_FRONT = 0.4
/** Length of one truss panel (between two verticals), about. */
export const TRUSS_PANEL = 3
/** Distance between two masts. */
export const MAST_SPACING = 24
/** How far behind the back wall the masts stand, and how much higher than the roof they go. */
export const MAST_OFFSET = 2
export const MAST_ABOVE = 12
/** Where the back-stay cable reaches the ground, behind the mast. */
export const BACKSTAY_LENGTH = 10
const CHORD = 0.25
const WEB = 0.15
const MAST = 0.8
const CABLE = 0.08

/** Number of floats in one 4x4 matrix. */
const MATRIX_SIZE = 16

/** A full box along the side-view segment a→b, `thickness` thick (all 6 faces). */
function member(out: TriangleBuilder, a: PlanPoint, b: PlanPoint, thickness: number) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (length < 1e-6) return
  const h = thickness / 2
  const n: PlanPoint = [(-(b[1] - a[1]) / length) * h, ((b[0] - a[0]) / length) * h]
  const p = (q: PlanPoint, side: number, z: number): Vec3 => [q[0] + n[0] * side, q[1] + n[1] * side, z]
  const corners: Vec3[] = [p(a, -1, -h), p(b, -1, -h), p(b, -1, h), p(a, -1, h), p(a, 1, -h), p(b, 1, -h), p(b, 1, h), p(a, 1, h)]
  block(out, corners)
  // block() leaves out its "bottom" face (here the -n side): add it, facing away from the member.
  const len = Math.hypot(n[0], n[1])
  out.quad(corners[0], corners[1], corners[2], corners[3], [-n[0] / len, -n[1] / len, 0])
}

/** Height of the roof's underside at distance `d` from the field line (follows the arch). */
function undersideAt(line: readonly PlanPoint[], d: number): number {
  for (let i = 1; i < line.length; i++) {
    const [d0, y0] = line[i - 1]
    const [d1, y1] = line[i]
    if (d <= d1 || i === line.length - 1) return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0 || 1)
  }
  return line[0][1]
}

/** One truss of a roof piece, in its unit frame (x = 0 at the front of the roof). */
export function buildTrussUnit(span: RoofSpan, style: RoofLook): MeshData {
  const out = new TriangleBuilder()
  const line = roofUnderside(span, style)
  const length = span.dBack + BACK_WALL_THICKNESS - span.dFront
  const panels = Math.max(2, Math.round(length / TRUSS_PANEL))
  const top = (x: number): PlanPoint => [x, undersideAt(line, span.dFront + x) - CHORD / 2]
  const bottom = (x: number): PlanPoint => {
    const t = top(x)
    return [x, t[1] - (TRUSS_DEPTH_FRONT + ((TRUSS_DEPTH_BACK - TRUSS_DEPTH_FRONT) * x) / length)]
  }
  for (let k = 0; k < panels; k++) {
    const x0 = (length * k) / panels
    const x1 = (length * (k + 1)) / panels
    member(out, top(x0), top(x1), CHORD) // top chord
    member(out, bottom(x0), bottom(x1), CHORD) // bottom chord
    member(out, bottom(x0), top(x0), WEB) // vertical
    // Diagonals zigzag (a Warren truss).
    member(out, k % 2 === 0 ? bottom(x0) : top(x0), k % 2 === 0 ? top(x1) : bottom(x1), WEB)
  }
  member(out, bottom(length), top(length), WEB) // last vertical, against the back wall
  return out.build()
}

/** Height of the mast tops of a roof piece. */
export function mastTopHeight(span: RoofSpan, style: RoofLook): number {
  return roofTopHeight(span, style) + MAST_ABOVE
}

/** One mast with its cables, in its unit frame (x = 0 at the back of the roof). */
export function buildMastUnit(span: RoofSpan, style: RoofLook): MeshData {
  const out = new TriangleBuilder()
  const back = span.dBack + BACK_WALL_THICKNESS
  const line = roofUnderside(span, style)
  const top = mastTopHeight(span, style)
  const head: PlanPoint = [MAST_OFFSET, top - 0.5]
  // Where the cables hold the roof: its top surface at the front and in the middle.
  // (a catalogue design is held at its frame, between the folds)
  const thickness = typeof style === 'string' ? roofTopHeight(span, style) - Math.max(...line.map((p) => p[1])) : roofThickness(style)
  const roofTopAt = (d: number) => undersideAt(line, d) + thickness
  const front = span.dFront + 0.3
  const middle = (span.dFront + back) / 2
  member(out, [MAST_OFFSET, 0], [MAST_OFFSET, top], MAST) // the mast
  member(out, head, [front - back, roofTopAt(front)], CABLE) // front cable
  member(out, head, [middle - back, roofTopAt(middle)], CABLE) // middle cable
  member(out, head, [MAST_OFFSET + BACKSTAY_LENGTH, 0], CABLE) // back-stay to the ground
  return out.build()
}

/** How one copy changes to fit a roof with points: every field left out changes nothing. */
interface CopyBend {
  /** Times as long along x. */
  along?: number
  /** Height gained per meter of x. */
  tilt?: number
  /** Times as tall. */
  tall?: number
  /** Meters up. */
  up?: number
  /** Where it starts (seen from above), instead of the path. */
  start?: PlanPoint
}

/**
 * Where each copy goes along a roof piece: at `fractions` of the path, with the unit's x axis
 * pointing outward, from the point at `dStart` to the point at `dEnd` (same fraction).
 * Returns 4x4 matrices (column-major, like three.js).
 *
 * The two points are not always straight out from each other (the diagonal of a square corner,
 * the ellipses of an oval), so the copy is stretched along x to reach the outer one exactly,
 * like the roof surface itself, which joins the same points.
 */
function placeAlong(path: PlanPath, fractions: readonly number[], dStart: number, dEnd: number, bend?: (fraction: number) => CopyBend): Float32Array {
  const matrices = new Float32Array(fractions.length * MATRIX_SIZE)
  const inner = path(dStart)
  const outer = path(dEnd)
  fractions.forEach((f, i) => {
    // With roof points (phase 30) each copy is also stretched, tilted and raised to reach the roof there.
    const { along = 1, tilt = 0, tall = 1, up = 0, start } = bend?.(f) ?? {}
    const a = start ?? pointAtFraction(inner, f).point
    const b = pointAtFraction(outer, f).point
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const ux = (b[0] - a[0]) / size
    const uz = (b[1] - a[1]) / size
    const stretch = size / (dEnd - dStart)
    const sx = stretch * along
    // Columns: x axis = outward (stretched), y axis = up, z axis = across (right-handed), then the position.
    matrices.set([ux * sx, tilt, uz * sx, 0, 0, tall, 0, 0, -uz, 0, ux, 0, a[0], up, a[1], 1], i * MATRIX_SIZE)
  })
  return matrices
}

export interface RoofStructureParts {
  /** The shape of one truss (or mast with its cables), in its unit frame. */
  unit: MeshData
  /** One matrix per copy. */
  matrices: Float32Array
}

/**
 * The exposed structure of one roof piece, in the section's local frame. `move` (phase 30): where the
 * points of the roof take a point of it, in the same frame, when the roof has points.
 */
export function buildRoofStructure(
  kind: RoofStructureKind,
  span: RoofSpan,
  path: PlanPath,
  style: RoofLook,
  move?: (p: Vec3) => Vec3,
): RoofStructureParts {
  const back = span.dBack + BACK_WALL_THICKNESS
  const depth = back - span.dFront
  // Both ends of the roof at a fraction of the piece, where the points put them. Each end has its own
  // height: in a corner they are not on the same ray.
  const edges = (f: number) => {
    const at = (d: number, y: number): Vec3 => {
      const [x, z] = pointAtFraction(path(d), f).point
      return move!([x, y, z])
    }
    return { front: at(span.dFront, span.heightFront), rear: at(back, span.heightBack) }
  }
  // A truss runs from the new front edge to the same back wall, under the roof.
  const trussBend = (f: number): CopyBend => {
    const { front, rear } = edges(f)
    const up = front[1] - span.heightFront
    return { tilt: (rear[1] - span.heightBack - up) / depth, up, start: [front[0], front[2]] }
  }
  // A mast stays on the ground, gets as tall as the roof asks, and its cables reach the new front edge.
  const mastBend = (f: number): CopyBend => {
    const { front, rear } = edges(f)
    const tall = rear[1] / span.heightBack
    const reach = Math.hypot(front[0] - rear[0], front[2] - rear[2])
    return { along: reach / depth, tall, tilt: (span.heightFront * tall - front[1]) / depth }
  }
  const length = polylineLength(path(span.dFront))
  if (kind === 'truss') {
    const count = Math.max(1, Math.round(length / TRUSS_SPACING))
    const fractions = Array.from({ length: count + 1 }, (_, k) => k / count)
    return { unit: buildTrussUnit(span, style), matrices: placeAlong(path, fractions, span.dFront, back, move && trussBend) }
  }
  const count = Math.max(1, Math.round(polylineLength(path(back)) / MAST_SPACING))
  const fractions = Array.from({ length: count }, (_, k) => (k + 0.5) / count)
  return { unit: buildMastUnit(span, style), matrices: placeAlong(path, fractions, back, back + MAST_OFFSET, move && mastBend) }
}
