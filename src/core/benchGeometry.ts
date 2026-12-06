// Substitutes' benches, all three styles (phase 18, steps 2 to 4): what is drawn. Pure functions: no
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
// Sunken (step 3): the same bench in a pit PIT_DEPTH deep (the seat is below the grass), with
// concrete walls, a few steps at each end and a low cover (at most SUNKEN_COVER_TOP above the
// grass). The ground around has holes where the pits are (pitHoles).
//
// In the stand (step 4): the seats go on the first STAND_BENCH_ROWS steps of the west lower tier,
// in the stretch the public seats leave free (rowGaps.ts), with a low concrete wall at each end
// (STAND_WALL_HEIGHT above each step). Rows follow the stand, even where it curves (oval).
// Step 5 (to keep the public and the bench apart): acrylic panels on the end walls and behind the
// last bench row, and a low sloping acrylic cover on them, all with steel frames:
//
//   side view                 ╱ back top: STAND_COVER_BACK above the floor of the row behind
//            cover  ╱‾‾‾‾‾‾‾‾‾│
//   front top ->  ╱  panel    │ <- back panel (the public sits behind it)
//   (STAND_COVER_FRONT ▔▔▔▔╗  │
//    above row 1)     wall  ╚═╗ <- steps
//
// All in world coordinates. The west touchline is z = -width/2; o grows outward (toward -z).

import {
  AREA_TOUCHLINE_GAP,
  BENCH_DEPTH,
  BENCH_FRONT_SPACE,
  BENCH_SEAT_WIDTH,
  benchPlaces,
  type GroundRect,
  benchStrip,
  rowSeats,
  STAND_BENCH_WALL,
  standBenchCut,
  westLowerTier,
} from './benches'
import { legPointAt } from './rowLayout'
import { legSpanAtX } from './seating'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { applyTransform, buildStepProfile, sectionTransform } from './standGeometry'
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
/** A cover profile: an elliptic arc from the back of the bench, over the seats, to its front edge. */
export interface CanopyShape {
  /** o and height of the center of the ellipse; its radii out and up; the angle where it ends (0 = back). */
  center: number
  base: number
  radiusOut: number
  radiusUp: number
  endAngle: number
}
/** Pitch level: from the back of the floor up to about 2.15 m, down to about 1.96 m at the front. */
export const PITCH_CANOPY: CanopyShape = {
  center: BENCH_FRONT + 0.7,
  base: 0.15,
  radiusOut: BENCH_BACK - (BENCH_FRONT + 0.7),
  radiusUp: 2,
  endAngle: (115 * Math.PI) / 180,
}
/** Sunken: the pit is PIT_DEPTH deep, with PIT_WALL concrete walls; the cover is at most SUNKEN_COVER_TOP high. */
export const PIT_DEPTH = 1.2
export const PIT_WALL = 0.2
export const SUNKEN_COVER_TOP = 1.2
export const SUNKEN_CANOPY: CanopyShape = {
  center: BENCH_FRONT + 0.9,
  base: 0,
  radiusOut: BENCH_BACK - (BENCH_FRONT + 0.9),
  radiusUp: SUNKEN_COVER_TOP,
  endAngle: (140 * Math.PI) / 180,
}
/** In the stand: height of the end walls above each step. */
export const STAND_WALL_HEIGHT = 1.1
/** In the stand: the cover is this high above the floor of the first bench row (front) and of the row behind the bench (back). */
export const STAND_COVER_FRONT = 2.1
export const STAND_COVER_BACK = 1
const FRAME_SIZE = 0.06
/** Steps at each end of the pit: how many, and how far each goes along the pit (narrower in the compact pit). */
const PIT_STEPS = 3
const PIT_STEP_GOING = 0.3
const COMPACT_STEP_GOING = 0.25
/** Compact benches (with the athletics track): the seat center is this far in front of the back. */
export const COMPACT_SEAT_FROM_BACK = 0.6

/** The cover profiles of the compact benches, in the strip [front, back]. */
export function compactCanopies(front: number, back: number): { pitch: CanopyShape; sunken: CanopyShape } {
  return {
    pitch: { center: front + 0.35, base: FLOOR_HEIGHT, radiusOut: back - (front + 0.35), radiusUp: 2, endAngle: (115 * Math.PI) / 180 },
    sunken: { center: front + 0.5, base: 0, radiusOut: back - (front + 0.5), radiusUp: SUNKEN_COVER_TOP, endAngle: (130 * Math.PI) / 180 },
  }
}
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

/** A point of a cover profile: o out from the touchline and height, at angle t (0 = back). */
export function canopyPoint(t: number, shape: CanopyShape = PITCH_CANOPY): [number, number] {
  return [shape.center + shape.radiusOut * Math.cos(t), shape.base + shape.radiusUp * Math.sin(t)]
}

/** The openings in the ground for the pits of sunken benches (world rectangles; none for other styles). */
export function pitHoles(spec: BenchSpec): GroundRect[] {
  if (spec.benches?.style !== 'sunken') return []
  const touchline = -spec.field.width / 2
  const { front, back } = benchStrip(spec)
  return benchPlaces(spec).map((place) => ({ xMin: place.area.xMin, xMax: place.area.xMax, zNear: touchline - front, zFar: touchline - back }))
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
  if (benches && benches.style !== 'stand') {
    const sunken = benches.style === 'sunken'
    // The strip of the bench: the usual one, or the compact one in front of the athletics track.
    const { front, back, compact } = benchStrip(spec)
    const depth = back - front
    const compactShapes = compactCanopies(front, back)
    const shape = sunken ? (compact ? compactShapes.sunken : SUNKEN_CANOPY) : compact ? compactShapes.pitch : PITCH_CANOPY
    const seatO = compact ? back - COMPACT_SEAT_FROM_BACK : SEAT_O
    const going = compact ? COMPACT_STEP_GOING : PIT_STEP_GOING
    const touchline = -spec.field.width / 2
    const z = (o: number) => touchline - o
    const stretch = BENCH_SEAT_WIDTH / MODEL_SLOT
    const seatY = sunken ? -PIT_DEPTH : FLOOR_HEIGHT
    for (const place of benchPlaces(spec)) {
      // Seats, turned half a turn (the models face -z; the field is +z from here).
      for (let k = 0; k < benches.seats; k++) {
        const x = place.xMin + (k + 0.5) * BENCH_SEAT_WIDTH
        seats.push(-stretch, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, x, seatY, z(seatO), 1)
      }
      // Pitch level: a floor slab a little past the end seats. Sunken: the pit fills the technical area's length.
      const x0 = sunken ? place.area.xMin : place.xMin - END_MARGIN
      const x1 = sunken ? place.area.xMax : place.xMax + END_MARGIN
      const middle = z((front + back) / 2)
      if (!sunken) axisBox(floors, [(x0 + x1) / 2, FLOOR_HEIGHT / 2, middle], x1 - x0, FLOOR_HEIGHT, depth)
      else {
        const length = x1 - x0
        // Floor, then the four walls (inside the opening, from the floor up to the grass).
        axisBox(floors, [(x0 + x1) / 2, -PIT_DEPTH - 0.075, middle], length, 0.15, depth)
        axisBox(floors, [(x0 + x1) / 2, -PIT_DEPTH / 2, z(front + PIT_WALL / 2)], length, PIT_DEPTH, PIT_WALL)
        axisBox(floors, [(x0 + x1) / 2, -PIT_DEPTH / 2, z(back - PIT_WALL / 2)], length, PIT_DEPTH, PIT_WALL)
        axisBox(floors, [x0 + PIT_WALL / 2, -PIT_DEPTH / 2, middle], PIT_WALL, PIT_DEPTH, depth)
        axisBox(floors, [x1 - PIT_WALL / 2, -PIT_DEPTH / 2, middle], PIT_WALL, PIT_DEPTH, depth)
        // Steps at each end, against the end wall: in the front half of the pit (the seats are
        // behind), or across the whole compact pit (narrower steps, clear of the end seats).
        const stepDepth = compact ? depth - 2 * PIT_WALL : 1
        const stepO = front + PIT_WALL + stepDepth / 2
        for (let k = 0; k < PIT_STEPS; k++) {
          const top = -PIT_DEPTH + (PIT_DEPTH * (PIT_STEPS - k)) / (PIT_STEPS + 1)
          const height = top + PIT_DEPTH
          for (const [edge, inward] of [
            [x0 + PIT_WALL, 1],
            [x1 - PIT_WALL, -1],
          ] as const) {
            const x = edge + inward * (k + 0.5) * going
            axisBox(floors, [x, -PIT_DEPTH + height / 2, z(stepO)], going, height, stepDepth)
          }
        }
      }
      // The cover: a curved shell swept along x, closed by two flat end panels.
      const profile = Array.from({ length: CANOPY_STEPS + 1 }, (_, i) => canopyPoint((shape.endAngle * i) / CANOPY_STEPS, shape))
      for (let i = 0; i < CANOPY_STEPS; i++) {
        const [o0, y0] = profile[i]
        const [o1, y1] = profile[i + 1]
        // Facing out of the ellipse (up and back, away from the seats under it).
        const mid = canopyPoint((shape.endAngle * (i + 0.5)) / CANOPY_STEPS, shape)
        const normal: Vec3 = [0, (mid[1] - shape.base) / shape.radiusUp ** 2, -(mid[0] - shape.center) / shape.radiusOut ** 2]
        canopy.quad([x0, y0, z(o0)], [x1, y0, z(o0)], [x1, y1, z(o1)], [x0, y1, z(o1)], normal)
      }
      const center: [number, number] = [shape.center, shape.base]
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
  if (benches?.style === 'stand') buildStandBenches(spec, { seats, walls: floors, frames: ribs, dashes, acrylic: canopy })
  return {
    seats: new Float32Array(seats),
    floors: new Float32Array(floors),
    ribs: new Float32Array(ribs),
    dashes: new Float32Array(dashes),
    canopy: canopy.build(),
  }
}

/** A unit box from p to q (any angle), `size` thick: a frame bar. */
function writeBar(out: number[], p: Vec3, q: Vec3, size: number) {
  const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  const length = Math.hypot(...d) || 1
  const unit: Vec3 = [d[0] / length, d[1] / length, d[2] / length]
  let side: Vec3 = [unit[2], 0, -unit[0]]
  if (Math.hypot(...side) < 1e-6) side = [1, 0, 0]
  const sideLength = Math.hypot(...side)
  side = [side[0] / sideLength, side[1] / sideLength, side[2] / sideLength]
  const third: Vec3 = [side[1] * unit[2] - side[2] * unit[1], side[2] * unit[0] - side[0] * unit[2], side[0] * unit[1] - side[1] * unit[0]]
  out.push(side[0] * size, side[1] * size, side[2] * size, 0, d[0], d[1], d[2], 0, third[0] * size, third[1] * size, third[2] * size, 0)
  out.push((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1)
}

interface StandOut {
  seats: number[]
  walls: number[]
  frames: number[]
  dashes: number[]
  acrylic: TriangleBuilder
}

/** In the stand: the seats on the first steps of the west lower tier, the end walls, the panels and cover, and the dashed lines. */
function buildStandBenches(spec: BenchSpec, { seats, walls, frames, dashes, acrylic }: StandOut) {
  const benches = spec.benches
  const tier = westLowerTier(spec)
  const cut = standBenchCut(benches)
  if (!benches || !tier || !cut) return
  const placement = { kind: 'side', side: 'west' } as const
  const transform = sectionTransform(placement, spec.field)
  const plan = sectionPlan(placement, resolvePlanLayout(spec), spec.field)
  const perRow = rowSeats(benches)
  const widen = BENCH_SEAT_WIDTH / MODEL_SLOT
  // The point of the row at distance d whose world x is X (the west side is turned half a turn: plan x = -X).
  const rowPoint = (d: number, X: number) => {
    for (const leg of plan.seatLegs(d)) {
      const span = legSpanAtX(leg, -X - 1e-3, -X + 1e-3)
      if (span) return legPointAt(leg, (span[0] + span[1]) / 2)
    }
    return null
  }
  const profile = buildStepProfile(tier)
  const steps = profile.slice(0, cut.rows)
  // The cover: a straight slope from the front of the first bench row to the back of the last one.
  const dFront = steps[0].dStart
  const dBack = steps[steps.length - 1].dEnd
  const frontTop = steps[0].y + STAND_COVER_FRONT
  const behind = profile[cut.rows]?.y ?? steps[steps.length - 1].y + tier.riserHeight
  const backTop = behind + STAND_COVER_BACK
  const coverAt = (d: number) => frontTop + ((backTop - frontTop) * (d - dFront)) / (dBack - dFront)
  const world = (d: number, X: number, y: number): Vec3 | null => {
    const p = rowPoint(d, X)
    return p ? applyTransform(transform, [p.x, y, p.z]) : null
  }
  for (const place of benchPlaces(spec)) {
    steps.forEach((step, row) => {
      const d = (step.dStart + step.dEnd) / 2
      // Full rows from the front; a shorter last row is centered.
      const count = Math.min(perRow, benches.seats - row * perRow)
      const start = place.xMin + ((perRow - count) / 2) * BENCH_SEAT_WIDTH
      for (let k = 0; k < count; k++) {
        const p = rowPoint(d, start + (k + 0.5) * BENCH_SEAT_WIDTH)
        if (!p) continue
        // The seat as the stand draws it (seatLayout writeSeat), turned with the section to world.
        const c = Math.cos(p.theta)
        const s = Math.sin(p.theta)
        const [x, y, z] = applyTransform(transform, [p.x, step.y, p.z])
        seats.push(-c * widen, 0, s * widen, 0, 0, 1, 0, 0, -s, 0, -c, 0, x, y, z, 1)
      }
      for (const X of [place.xMin - STAND_BENCH_WALL / 2, place.xMax + STAND_BENCH_WALL / 2]) {
        const p = rowPoint(d, X)
        if (!p) continue
        const [x, y, z] = applyTransform(transform, [p.x, step.y, p.z])
        axisBox(walls, [x, y + STAND_WALL_HEIGHT / 2, z], STAND_BENCH_WALL, STAND_WALL_HEIGHT, tier.rowDepth)
      }
    })
    const ends = [place.xMin - STAND_BENCH_WALL / 2, place.xMax + STAND_BENCH_WALL / 2]
    // Side panels: on each end wall, from its top up to the cover, row by row (with a frame on top).
    for (const [e, X] of ends.entries()) {
      // ends[0] is always the end with the smaller x: its panel faces -x.
      const outward: Vec3 = [e === 0 ? -1 : 1, 0, 0]
      for (const step of steps) {
        const bottom = step.y + STAND_WALL_HEIGHT
        const a = world(step.dStart, X, bottom)
        const b = world(step.dEnd, X, bottom)
        const c = world(step.dEnd, X, coverAt(step.dEnd))
        const d = world(step.dStart, X, coverAt(step.dStart))
        if (!a || !b || !c || !d) continue
        acrylic.triangle(a, b, c, outward)
        acrylic.triangle(a, c, d, outward)
        writeBar(frames, d, c, FRAME_SIZE)
      }
      // The front post: from the wall up to the front of the cover.
      const foot = world(dFront, X, steps[0].y + STAND_WALL_HEIGHT)
      const head = world(dFront, X, frontTop)
      if (foot && head) writeBar(frames, foot, head, FRAME_SIZE * 1.5)
    }
    // Back panel and cover, in strips across the bench (they follow the stand where it curves).
    const strips = 4
    const x0 = ends[0] - STAND_BENCH_WALL / 2
    const x1 = ends[1] + STAND_BENCH_WALL / 2
    for (let k = 0; k < strips; k++) {
      const xa = x0 + ((x1 - x0) * k) / strips
      const xb = x0 + ((x1 - x0) * (k + 1)) / strips
      const backA = world(dBack, xa, behind)
      const backB = world(dBack, xb, behind)
      const topA = world(dBack, xa, backTop)
      const topB = world(dBack, xb, backTop)
      const frontA = world(dFront, xa, frontTop)
      const frontB = world(dFront, xb, frontTop)
      if (!backA || !backB || !topA || !topB || !frontA || !frontB) continue
      acrylic.triangle(backA, backB, topB, [0, 0, 1])
      acrylic.triangle(backA, topB, topA, [0, 0, 1])
      // The cover faces up (and a little toward the field, where it is lower).
      const up: Vec3 = [0, dBack - dFront, backTop - frontTop]
      const length = Math.hypot(...up)
      const normal: Vec3 = [0, up[1] / length, up[2] / length]
      acrylic.triangle(frontA, frontB, topB, normal)
      acrylic.triangle(frontA, topB, topA, normal)
      writeBar(frames, frontA, frontB, FRAME_SIZE * 1.5)
      writeBar(frames, topA, topB, FRAME_SIZE * 1.5)
    }
    areaDashes(place.area, dashes)
  }
}
