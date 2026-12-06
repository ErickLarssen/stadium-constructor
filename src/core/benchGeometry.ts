// Substitutes' benches, pitch-level style (phase 18, step 2): what is drawn. Pure functions: no
// React, no three.js. Where the benches go comes from core/benches.ts.
//
//   cross-section of one bench (o = meters out from the touchline, west side)
//
//            ╭──────╮  <- curved acrylic cover on steel ribs (CANOPY_*)
//           ╱        │
//          ╱   ┌┐    │
//         │   └┘│    │  <- seat (faces the field)
//   ┈┈┈┈┈┈┈┈┈┈▬▬▬▬▬▬▬▬▬  <- concrete floor (o from BENCH_FRONT to BENCH_BACK)
//   1 m  ↑front of the technical area (dashed line)
//
// All in world coordinates. The west touchline is z = -width/2; o grows outward (toward -z).

import { AREA_TOUCHLINE_GAP, BENCH_DEPTH, BENCH_FRONT_SPACE, BENCH_SEAT_WIDTH, benchPlaces, type GroundRect } from './benches'
import { type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { StadiumSpec } from './spec'

/** Where the bench floor starts and ends (meters out from the touchline). */
export const BENCH_FRONT = AREA_TOUCHLINE_GAP + BENCH_FRONT_SPACE
export const BENCH_BACK = BENCH_FRONT + BENCH_DEPTH
/** Floor slab height, and where the seats stand on it (o of the seat center). */
export const FLOOR_HEIGHT = 0.15
export const SEAT_O = BENCH_FRONT + 1.1
/** The seat models are drawn for this slot width (core/seatModels.ts). */
const MODEL_SLOT = 0.5
/** The floor and the cover go this far past the end seats. */
const END_MARGIN = 0.4
/** Cover: an elliptic arc from the back of the floor, over the seats, to its front edge. */
export const CANOPY_CENTER = BENCH_FRONT + 0.7
export const CANOPY_RADIUS_OUT = BENCH_BACK - CANOPY_CENTER
export const CANOPY_RADIUS_UP = 2
export const CANOPY_END_ANGLE = (115 * Math.PI) / 180
const CANOPY_STEPS = 12
/** Steel ribs under the cover: about one every RIB_SPACING meters, RIB_SIZE thick. */
export const RIB_SPACING = 1.5
const RIB_SIZE = 0.08
/** Dashed line of the technical area: dash and gap lengths, line width, height above the ground. */
export const DASH = 0.5
export const DASH_GAP = 0.5
export const DASH_WIDTH = 0.12
const DASH_Y = 0.045
const DASH_THICKNESS = 0.01

type BenchSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>

/** A point of the cover profile: o out from the touchline and height, at angle t (0 = back, at the floor). */
export function canopyPoint(t: number): [number, number] {
  return [CANOPY_CENTER + CANOPY_RADIUS_OUT * Math.cos(t), FLOOR_HEIGHT + CANOPY_RADIUS_UP * Math.sin(t)]
}

export interface BenchParts {
  /** Seats: one matrix each (column-major 4×4), for the seat model (facing the field, +z). */
  seats: Float32Array
  /** Floors, steel ribs and the dashes of the technical areas: unit boxes. */
  floors: Float32Array
  ribs: Float32Array
  dashes: Float32Array
  /** The acrylic cover (curved shell and its two end panels). */
  canopy: MeshData
}

/** A unit box with its axes along x, y, z (scaled), centered at c. */
function axisBox(out: number[], c: Vec3, sx: number, sy: number, sz: number) {
  out.push(sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, c[0], c[1], c[2], 1)
}

/** A unit box from p to q in a plane x = const (a rib piece), `size` thick. */
function ribPiece(out: number[], x: number, p: [number, number], q: [number, number], z: (o: number) => number) {
  const dz = z(q[0]) - z(p[0])
  const dy = q[1] - p[1]
  const length = Math.hypot(dz, dy) || 1
  // Columns: x axis, the piece's direction (scaled by its length), the third axis.
  out.push(RIB_SIZE, 0, 0, 0, 0, dy, dz, 0, 0, (-dz / length) * RIB_SIZE, (dy / length) * RIB_SIZE, 0)
  out.push(x, (p[1] + q[1]) / 2, (z(p[0]) + z(q[0])) / 2, 1)
}

/** The dashes along a straight segment from a to b (on the ground). */
function dashLine(out: number[], a: [number, number], b: [number, number]) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const count = Math.max(1, Math.floor((length + DASH_GAP) / (DASH + DASH_GAP)))
  const used = count * DASH + (count - 1) * DASH_GAP
  const ux = (b[0] - a[0]) / length
  const uz = (b[1] - a[1]) / length
  for (let k = 0; k < count; k++) {
    const s = (length - used) / 2 + k * (DASH + DASH_GAP) + DASH / 2
    const x = a[0] + ux * s
    const z = a[1] + uz * s
    // Along x: long in x; along z: long in z.
    if (Math.abs(ux) > Math.abs(uz)) axisBox(out, [x, DASH_Y, z], DASH, DASH_THICKNESS, DASH_WIDTH)
    else axisBox(out, [x, DASH_Y, z], DASH_WIDTH, DASH_THICKNESS, DASH)
  }
}

/** The dashed line of a technical area: its front and its two sides (the back is the bench). */
export function areaDashes(area: GroundRect, out: number[] = []): number[] {
  dashLine(out, [area.xMin, area.zNear], [area.xMax, area.zNear])
  dashLine(out, [area.xMin, area.zNear], [area.xMin, area.zFar])
  dashLine(out, [area.xMax, area.zNear], [area.xMax, area.zFar])
  return out
}

/** Everything to draw the pitch-level benches (empty for other styles or without benches). */
export function buildBenchParts(spec: BenchSpec): BenchParts {
  const seats: number[] = []
  const floors: number[] = []
  const ribs: number[] = []
  const dashes: number[] = []
  const canopy = new TriangleBuilder()
  const benches = spec.benches
  if (benches?.style === 'pitch') {
    const touchline = -spec.field.width / 2
    const z = (o: number) => touchline - o
    const stretch = BENCH_SEAT_WIDTH / MODEL_SLOT
    for (const place of benchPlaces(spec)) {
      // Seats, turned half a turn (the models face -z; the field is +z from here).
      for (let k = 0; k < benches.seats; k++) {
        const x = place.xMin + (k + 0.5) * BENCH_SEAT_WIDTH
        seats.push(-stretch, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, x, FLOOR_HEIGHT, z(SEAT_O), 1)
      }
      const x0 = place.xMin - END_MARGIN
      const x1 = place.xMax + END_MARGIN
      axisBox(floors, [(x0 + x1) / 2, FLOOR_HEIGHT / 2, z((BENCH_FRONT + BENCH_BACK) / 2)], x1 - x0, FLOOR_HEIGHT, BENCH_DEPTH)
      // The cover: a curved shell swept along x, closed by two flat end panels.
      const profile = Array.from({ length: CANOPY_STEPS + 1 }, (_, i) => canopyPoint((CANOPY_END_ANGLE * i) / CANOPY_STEPS))
      for (let i = 0; i < CANOPY_STEPS; i++) {
        const [o0, y0] = profile[i]
        const [o1, y1] = profile[i + 1]
        // Facing out of the ellipse (up and back, away from the seats under it).
        const mid = canopyPoint((CANOPY_END_ANGLE * (i + 0.5)) / CANOPY_STEPS)
        const normal: Vec3 = [0, (mid[1] - FLOOR_HEIGHT) / CANOPY_RADIUS_UP ** 2, -(mid[0] - CANOPY_CENTER) / CANOPY_RADIUS_OUT ** 2]
        canopy.quad([x0, y0, z(o0)], [x1, y0, z(o0)], [x1, y1, z(o1)], [x0, y1, z(o1)], normal)
      }
      const center: [number, number] = [CANOPY_CENTER, FLOOR_HEIGHT]
      for (const [x, side] of [
        [x0, -1],
        [x1, 1],
      ] as const) {
        for (let i = 0; i < CANOPY_STEPS; i++) {
          const [o0, y0] = profile[i]
          const [o1, y1] = profile[i + 1]
          canopy.triangle([x, center[1], z(center[0])], [x, y0, z(o0)], [x, y1, z(o1)], [side, 0, 0])
        }
      }
      // Ribs: one at each end and about every RIB_SPACING between, following the profile.
      const count = Math.max(1, Math.round((x1 - x0) / RIB_SPACING))
      for (let r = 0; r <= count; r++) {
        const x = x0 + ((x1 - x0) * r) / count
        for (let i = 0; i < CANOPY_STEPS; i++) ribPiece(ribs, x, profile[i], profile[i + 1], z)
      }
      areaDashes(place.area, dashes)
    }
  }
  return {
    seats: new Float32Array(seats),
    floors: new Float32Array(floors),
    ribs: new Float32Array(ribs),
    dashes: new Float32Array(dashes),
    canopy: canopy.build(),
  }
}
