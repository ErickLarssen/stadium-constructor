// Elements around the stadium (phase 20, step 3): the access plaza, the parking lots, the
// streets and the trees. Each one is turned on or off; choosing an environment turns on the ones
// that suit it (DEFAULT_ELEMENTS). Pure functions: no React, no three.js.
//
// Everything stays out of a RESERVED box around the stadium: its outer edge (stands, roof,
// masts), the exit towers and the floodlight towers, plus CLEARANCE. Around that box:
//   plaza   a paved band PLAZA_WIDTH wide (with rounded corners), holed for sunken benches
//   streets four roads, from the plaza (or the box) out to where the distant landscape starts
//   parking four lots past the ends of the plaza, beside the north and south roads, with
//           painted stalls and parked cars
//   trees   along the edge of the plaza and both sides of the roads (with branches and leaves,
//           core/treeShape.ts, phase 34)
// Positions come from fixed calculations (no Math.random): a link shows the same scene.

import { stadiumBounds } from './cameraFraming'
import { RAMP_OUTER_RADIUS } from './exitRamps'
import { exitAnchors, TOWER_GAP } from './exitAnchors'
import { siteEdges } from './site'
import { STREET_REACH } from './siteLimits'
import { LANDSCAPE_INNER, randomSequence } from './landscape'
import type { StadiumSpec } from './spec'
import type { Environment } from './surroundings'
import { placeTree, type TreePlacement } from './treeShape'

export type SurroundingElement = NonNullable<NonNullable<StadiumSpec['surroundings']>['elements']>[number]
export const SURROUNDING_ELEMENTS: readonly SurroundingElement[] = ['plaza', 'parking', 'streets', 'trees']

/** What comes on with each environment (it can be changed after). */
export const DEFAULT_ELEMENTS: Record<Environment, SurroundingElement[]> = {
  city: ['plaza', 'parking', 'streets', 'trees'],
  park: ['plaza', 'parking', 'trees'],
  countryside: ['parking', 'streets'],
  desert: ['plaza', 'parking', 'streets'],
  mountains: ['parking', 'streets', 'trees'],
  coast: ['plaza', 'streets', 'trees'],
}

/** Meters kept free past the stadium and its towers. */
export const CLEARANCE = 15
export const PLAZA_WIDTH = 35
export const PLAZA_CORNER = 30
export const ROAD_WIDTH = 14
/** Parking lot: gap from the plaza, size (along x, along z), gap from the road. */
export const LOT_GAP = 10
export const LOT_LENGTH = 90
export const LOT_WIDTH = 64
export const LOT_ROAD_GAP = 8
/** A stall: width (along the row) and depth, 2.5 × 5 m, REFERENCIAS.md §4 (vaga de automóvel); the aisle between double rows (a look). */
export const STALL_WIDTH = 2.5
export const STALL_DEPTH = 5
export const LOT_AISLE = 6
/** About this share of the stalls has a car. */
export const CAR_SHARE = 0.65

/** A flat rectangle on the ground: x from x0 to x1, z from z0 to z1. */
export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}

/** A painted mark or a car, centered at (x, z); `along` is its size along x, `across` along z. */
export interface Mark {
  x: number
  z: number
  along: number
  across: number
}

export interface Car {
  x: number
  z: number
  /** 0 = the car points along +z (its front toward (sin angle, cos angle)). */
  angle: number
  color: string
}

export interface SurroundingLayout {
  /** The reserved box around the stadium: half sizes along x and z. */
  reserved: { halfLength: number; halfWidth: number }
  /** The plaza (outer edge, half sizes and corner radius), or null. */
  plaza: { halfLength: number; halfWidth: number; corner: number } | null
  roads: Rect[]
  roadMarks: Mark[]
  lots: Rect[]
  stallLines: Mark[]
  cars: Car[]
  trees: TreePlacement[]
}

type ElementsSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'surroundings'> & Partial<Pick<StadiumSpec, 'facade' | 'site'>>

/** How far the widest outside exit (a helical ramp) reaches out from its corner of the stand. */
export const EXIT_REACH = TOWER_GAP + 2 * RAMP_OUTER_RADIUS

/** The farthest points the outside exits could reach, one per corner (world x, z). */
export function exitReach(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'> & Partial<Pick<StadiumSpec, 'facade'>>): [number, number][] {
  return exitAnchors(spec, 0).map((a) => [a.x + a.ux * (EXIT_REACH + a.reach), a.z + a.uz * (EXIT_REACH + a.reach)])
}

/**
 * The reserved box: the stadium (stands, roof, masts) and the room of its outside exits, plus
 * CLEARANCE. The floodlight masts stand on the stands (core/floodlights.ts): inside the stadium.
 */
export function reservedBox(spec: Omit<ElementsSpec, 'surroundings'>): { halfLength: number; halfWidth: number } {
  const bounds = stadiumBounds(spec as StadiumSpec)
  const feet = exitReach(spec)
  const farX = Math.max(bounds.halfLength, ...feet.map(([x]) => Math.abs(x)))
  const farZ = Math.max(bounds.halfWidth, ...feet.map(([, z]) => Math.abs(z)))
  // A lot (phase 32): what is around starts past it.
  // With streets along it (step 2), past them.
  const lot = spec.site ? siteEdges(spec.site) : null
  const streets = new Set(spec.site?.streets ?? [])
  const past = (side: 'north' | 'south' | 'east' | 'west') => (lot ? lot[side] + (streets.has(side) ? STREET_REACH : 0) + 2 : 0)
  return {
    halfLength: Math.max(farX + CLEARANCE, past('north'), past('south')),
    halfWidth: Math.max(farZ + CLEARANCE, past('east'), past('west')),
  }
}

const CAR_COLORS = ['#e8e8e6', '#1f2226', '#8d9196', '#b3221e', '#24457a', '#c9c5bb', '#5a5f66', '#2f5e3a']

/** The stalls, lines and cars of one lot (its rectangle in absolute values, then mirrored by sx, sz). */
function addLot(out: SurroundingLayout, lot: Rect, random: () => number) {
  const stalls = Math.floor((lot.x1 - lot.x0 - 8) / STALL_WIDTH)
  const xStart = (lot.x0 + lot.x1) / 2 - (stalls * STALL_WIDTH) / 2
  const xMid = (lot.x0 + lot.x1) / 2
  for (let z = lot.z0 + LOT_AISLE; z + 2 * STALL_DEPTH <= lot.z1 - LOT_AISLE; z += 2 * STALL_DEPTH + LOT_AISLE) {
    // A double row, back to back: dividers through both rows, a line between them.
    for (let k = 0; k <= stalls; k++) out.stallLines.push({ x: xStart + k * STALL_WIDTH, z: z + STALL_DEPTH, along: 0.12, across: 2 * STALL_DEPTH })
    out.stallLines.push({ x: xMid, z: z + STALL_DEPTH, along: stalls * STALL_WIDTH, across: 0.12 })
    for (const half of [0, 1]) {
      for (let k = 0; k < stalls; k++) {
        const roll = random()
        const color = CAR_COLORS[Math.floor(random() * CAR_COLORS.length)]
        // Parked nose in: toward the line between the two rows (phase 37).
        if (roll < CAR_SHARE) out.cars.push({ x: xStart + (k + 0.5) * STALL_WIDTH, z: z + (half + 0.5) * STALL_DEPTH, angle: half === 0 ? 0 : Math.PI, color })
      }
    }
  }
}

/** A tree at (x, z), sized by the random sequence: round crowns, with a palm now and then on the plaza. */
function addTree(out: SurroundingLayout, x: number, z: number, random: () => number, palms = 0) {
  out.trees.push(placeTree(x, z, random() < palms ? 'palm' : 'broad', random))
}

/** Points every `step` meters along a rounded rectangle (half sizes hx, hz, corner radius r). */
function roundedRectPoints(hx: number, hz: number, r: number, step: number): [number, number][] {
  const points: [number, number][] = []
  const straightX = 2 * (hx - r)
  const straightZ = 2 * (hz - r)
  const arc = (Math.PI / 2) * r
  const perimeter = 2 * (straightX + straightZ) + 4 * arc
  const count = Math.max(4, Math.round(perimeter / step))
  for (let i = 0; i < count; i++) {
    let s = (i / count) * perimeter
    // Walk: top edge (z = hz, x from -(hx - r) to hx - r), corner, right edge, ...
    const pieces: (['line', number, [number, number], [number, number]] | ['arc', number, [number, number], number])[] = [
      ['line', straightX, [-(hx - r), hz], [1, 0]],
      ['arc', arc, [hx - r, hz - r], Math.PI / 2],
      ['line', straightZ, [hx, hz - r], [0, -1]],
      ['arc', arc, [hx - r, -(hz - r)], 0],
      ['line', straightX, [hx - r, -hz], [-1, 0]],
      ['arc', arc, [-(hx - r), -(hz - r)], -Math.PI / 2],
      ['line', straightZ, [-hx, -(hz - r)], [0, 1]],
      ['arc', arc, [-(hx - r), hz - r], Math.PI],
    ]
    for (const piece of pieces) {
      if (s > piece[1]) {
        s -= piece[1]
        continue
      }
      if (piece[0] === 'line') points.push([piece[2][0] + piece[3][0] * s, piece[2][1] + piece[3][1] * s])
      else {
        const a = piece[3] - s / r
        points.push([piece[2][0] + r * Math.cos(a), piece[2][1] + r * Math.sin(a)])
      }
      break
    }
  }
  return points
}

export function buildSurroundingElements(spec: ElementsSpec): SurroundingLayout {
  const reserved = reservedBox(spec)
  const elements = new Set(spec.surroundings?.elements ?? [])
  const out: SurroundingLayout = { reserved, plaza: null, roads: [], roadMarks: [], lots: [], stallLines: [], cars: [], trees: [] }
  if (!spec.surroundings) return out
  const random = randomSequence(97)
  const px = reserved.halfLength + PLAZA_WIDTH
  const pz = reserved.halfWidth + PLAZA_WIDTH
  if (elements.has('plaza')) out.plaza = { halfLength: px, halfWidth: pz, corner: PLAZA_CORNER }
  const half = ROAD_WIDTH / 2
  const end = LANDSCAPE_INNER

  if (elements.has('streets')) {
    // Roads start under the edge of the plaza (or at the reserved box without it).
    const startX = elements.has('plaza') ? px - 2 : reserved.halfLength
    const startZ = elements.has('plaza') ? pz - 2 : reserved.halfWidth
    for (const sign of [1, -1]) {
      out.roads.push(sign > 0 ? { x0: startX, x1: end, z0: -half, z1: half } : { x0: -end, x1: -startX, z0: -half, z1: half })
      out.roads.push(sign > 0 ? { x0: -half, x1: half, z0: startZ, z1: end } : { x0: -half, x1: half, z0: -end, z1: -startZ })
      // Dashed center lines: 3 m dashes every 9 m.
      for (let s = startX + 6; s + 3 < end; s += 9) out.roadMarks.push({ x: sign * (s + 1.5), z: 0, along: 3, across: 0.15 })
      for (let s = startZ + 6; s + 3 < end; s += 9) out.roadMarks.push({ x: 0, z: sign * (s + 1.5), along: 0.15, across: 3 })
    }
  }

  if (elements.has('parking')) {
    const x0 = px + LOT_GAP
    const x1 = x0 + LOT_LENGTH
    const z0 = half + LOT_ROAD_GAP
    const z1 = z0 + LOT_WIDTH
    if (x1 < end - 10) {
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          const before = { stallLines: out.stallLines.length, cars: out.cars.length }
          addLot(out, { x0, x1, z0, z1 }, random)
          // Mirror what this lot added.
          for (const line of out.stallLines.slice(before.stallLines)) {
            line.x *= sx
            line.z *= sz
          }
          for (const car of out.cars.slice(before.cars)) {
            car.x *= sx
            car.z *= sz
            // The front (sin a, cos a) mirrored too.
            car.angle = Math.atan2(sx * Math.sin(car.angle), sz * Math.cos(car.angle))
          }
          out.lots.push({ x0: Math.min(sx * x0, sx * x1), x1: Math.max(sx * x0, sx * x1), z0: Math.min(sz * z0, sz * z1), z1: Math.max(sz * z0, sz * z1) })
        }
      }
    }
  }

  if (elements.has('trees')) {
    // Around the plaza, 5 m inside its edge, leaving the road entrances free.
    for (const [x, z] of roundedRectPoints(px - 5, pz - 5, PLAZA_CORNER - 5, 14)) {
      if (Math.abs(x) < half + 6 || Math.abs(z) < half + 6) continue
      addTree(out, x, z, random, 0.25)
    }
    // Both sides of the roads, 3 m off their edge.
    if (elements.has('streets')) {
      const side = half + 3
      for (const road of out.roads) {
        const alongX = road.x1 - road.x0 > road.z1 - road.z0
        const from = alongX ? road.x0 : road.z0
        const to = alongX ? road.x1 : road.z1
        for (let s = from + 10; s < to - 10; s += 16) {
          for (const offset of [side, -side]) addTree(out, alongX ? s : offset, alongX ? offset : s, random)
        }
      }
    }
  }
  return out
}
