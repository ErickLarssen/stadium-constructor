// The two perimeters around the stadium (phase 33, step 1; REFERENCIAS.md §3 and §4, FIFA 5.1):
// - the outer one, a fence (search of people and vehicles), on the lot line, the edge of the
//   plaza, or FENCE_FREE out from the stadium; open where the public comes in;
// - step 2: entry gates in front of the turnstiles and exit gates of their own between them, as
//   wide as the exit flow needs (feasibility exitGateWidthNeeded), drawn as open swing leaves;
// - step 3: the team bus bay and the mixed zone on the main (west) side, against the outside wall
//   (REFERENCIAS.md §4: FIFA 6.1, dressing rooms near the main stand), beside the turnstiles;
// - step 4: the TV compound (its area by the UEFA category, §4) against the west wall on the other
//   side of the middle bank, and the VIP parking (spaces by category) on the west half, inside the
//   fence, off the walkways from the gates to the stadium (§4: cars and people apart);
// - the inner one, the turnstiles (tickets), in 8 banks around the outside wall: one in the
//   middle of each side and one at each corner. Turnstiles are not exits (§4).
// Sunken stadium (phase 32): everything at street level. With a lake the water is the outer
// perimeter (no fence) and the turnstiles stand at the heads of the footbridges, on the sidewalk
// (SIDEWALK_WIDTH) just past the lot.
// Pure functions: no React, no three.js.

import { exitAnchors } from './exitAnchors'
import { RAMP_OUTER_RADIUS } from './exitRamps'
import { exitGateWidthNeeded, FIGURES, operationNeeds, turnstilesNeeded, uefaCategory } from './figures'
import { stadiumExtents } from './site'
import { lotEdges } from './siteCut'
import { HILL_RUN, SIDEWALK_WIDTH, sunkenFill } from './siteLimits'
import type { StadiumSpec } from './spec'
import { footbridges, hillHeights, isSunken, stadiumFootprint } from './sunkenSite'
import { EXIT_REACH, PLAZA_CORNER, PLAZA_WIDTH, reservedBox, STALL_DEPTH, STALL_WIDTH } from './surroundingElements'

/** The outer fence: at least 2.5 m high, REFERENCIAS.md §3 (FIFA 5.1). */
export const FENCE_HEIGHT = 2.5
/** A post every this many meters, the fence this far inside the lot or the plaza, and this far out without either (a look). */
export const FENCE_STEP = 2.5
export const FENCE_INSET = 1
export const FENCE_FREE = 25
/**
 * One turnstile: a lane of 0.75 m plus its cabinet, 1.5 m long, 1 m high. REFERENCIAS.md §3,
 * [Secundária] (fabricante: passagem de 600 a 900 mm, módulo de 1,4 a 1,6 m, altura de cerca de 1 m).
 */
export const TURNSTILE = { pitch: 0.9, cabinet: 0.15, length: 1.5, height: 1 }
/** The banks this far out from the outside wall, with this much room before the fence (a look). */
export const TURNSTILE_SETBACK = 8
export const FENCE_ROOM = 3
/** The fence opens this much past each end of a bank (a look). */
export const OPENING_EXTRA = 3

type Point = [number, number]

/** A bank of turnstiles: its middle, the direction out from the stadium (radians, 0 = +x), how many. */
export interface TurnstileBank {
  x: number
  z: number
  angle: number
  count: number
  /** Along the bank (meters). */
  width: number
}

export interface Perimeter {
  /** The outer fence as a closed line (world [x, z]), or null (off, or a lake). */
  fence: Point[] | null
  /** The fence posts and panels that are drawn: the line without its openings. */
  panels: { from: Point; to: Point }[]
  banks: TurnstileBank[]
  turnstiles: number
  /** The fence panels left open (one leaf each): in front of the banks ('entry') or exits of their own. */
  gates: { from: Point; to: Point; kind: 'entry' | 'exit' }[]
  /** Width all the exit gates need together (meters; 0 without a fence). */
  exitWidth: number
  /** Step 3: the team bus bay and the mixed zone, or why there is none (null: not asked for). */
  team: TeamArea | { missing: 'room' | 'sunken' | 'wall' } | null
  /** Step 4: the TV compound, or why there is none (null: not asked for). */
  tv: TvArea | { missing: 'room' | 'sunken' | 'wall' } | null
  /** Step 4: the VIP parking spaces drawn (centers; 2.5 m along x, 5 m along z) and how many the category asks. */
  vip: { stalls: Point[]; needed: number } | { missing: 'sunken'; needed: number } | null
}

/** The TV compound against the west wall: x1 to x2, from the wall (wallZ) out to outZ; the trucks parked in it (centers). */
export interface TvArea {
  x1: number
  x2: number
  wallZ: number
  outZ: number
  area: number
  trucks: Point[]
}

/** The TV compound this deep from the wall (a look: a 14 m truck plus room to drive behind it). */
export const TV_DEPTH = 20
/** A TV truck: a simple truck, at most 14 m × 2.6 m, REFERENCIAS.md §4 (CONTRAN 882/2021); 4 m high (a look). Room between them (a look). */
export const TV_TRUCK = { length: 14, width: 2.6, height: 4, gap: 3 }
/** The aisle the VIP cars drive along: 5 m for spaces at 90°, REFERENCIAS.md §4 [Secundária]. */
export const VIP_AISLE = 5
/** Room kept from the outside wall and around the exit ramps (a look). */
const VIP_CLEAR = 3
/** Fewest spaces side by side worth a row (a look: no lone spaces). */
const VIP_RUN = 4

/**
 * The team area on the west side (world z < 0 is out), along x from x1 to x2: the mixed zone from the
 * wall (wallZ) out to mixedZ, the bay from mixedZ out to bayZ, and the buses parked in it (centers).
 */
export interface TeamArea {
  x1: number
  x2: number
  wallZ: number
  mixedZ: number
  bayZ: number
  buses: Point[]
}

/** One coach: at most 14 m long and 2.6 m wide, REFERENCIAS.md §4 (CONTRAN 882/2021); 3.8 m high (a look, under its 4.4 m). */
export const BUS = { length: 14, width: 2.6, height: 3.8 }
/** Room between and around the buses, the depth of the mixed zone and of the bay, room left before the turnstiles (a look). */
export const TEAM = { gap: 3, mixed: 6, bay: 8, clear: 4 }

/** Every z where the line x = const crosses the closed line. */
function crossingsAtX(polygon: readonly Point[], x: number): number[] {
  const out: number[] = []
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i]
    const [bx, bz] = polygon[(i + 1) % polygon.length]
    if ((ax - x) * (bx - x) > 0 || ax === bx) continue
    out.push(az + ((x - ax) / (bx - ax)) * (bz - az))
  }
  return out
}

/** Whether two plan rectangles (x and z ranges) overlap. */
function overlaps(a: [number, number, number, number], b: [number, number, number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3]
}

/** The plan box a bank takes, canopy included. */
function bankBox(bank: TurnstileBank): [number, number, number, number] {
  const along = bank.angle + Math.PI / 2
  const [hw, hd] = [bank.width / 2 + CANOPY.over, TURNSTILE.length / 2 + CANOPY.over]
  const dx = Math.abs(Math.cos(along)) * hw + Math.abs(Math.cos(bank.angle)) * hd
  const dz = Math.abs(Math.sin(along)) * hw + Math.abs(Math.sin(bank.angle)) * hd
  return [bank.x - dx, bank.x + dx, bank.z - dz, bank.z + dz]
}

/**
 * Where the team area goes: against the west wall, first just past the middle bank toward +x, then
 * toward -x; without turnstiles, in the middle. Not with a lake or a hill around a sunken stadium (no
 * flat ground against the wall), nor where it would cross the fence or a bank.
 */
export function teamArea(spec: PerimeterSpec, footprint: readonly Point[], banks: readonly TurnstileBank[], fence: readonly Point[] | null): Perimeter['team'] {
  if (isSunken(spec.site) && sunkenFill(spec.site) !== 'ground') return { missing: 'sunken' }
  const length = 2 * BUS.length + 3 * TEAM.gap
  const middle = banks.find((bank) => Math.abs(bank.angle - (3 * Math.PI) / 2) < 1e-6)
  const reach = middle ? middle.width / 2 + CANOPY.over + TEAM.clear : -length / 2
  const starts = middle ? [reach, -reach - length] : [reach]
  let missing: 'room' | 'wall' = 'wall'
  for (const x1 of starts) {
    const x2 = x1 + length
    let wallZ = Infinity
    for (let x = x1; x <= x2 + 1e-9; x += 1) {
      const out = crossingsAtX(footprint, x).filter((z) => z < 0)
      if (out.length > 0) wallZ = Math.min(wallZ, ...out)
    }
    if (!Number.isFinite(wallZ)) continue
    missing = 'room'
    const mixedZ = wallZ - TEAM.mixed
    const bayZ = mixedZ - TEAM.bay
    const box: [number, number, number, number] = [x1, x2, bayZ, wallZ]
    if (banks.some((bank) => overlaps(box, bankBox(bank)))) continue
    if (fence && [x1, x2].some((x) => Math.min(...crossingsAtX(fence, x)) > bayZ - 1)) continue
    const z = bayZ + TEAM.bay / 2
    const buses: Point[] = [0, 1].map((k) => [x1 + TEAM.gap + BUS.length / 2 + k * (BUS.length + TEAM.gap), z])
    return { x1, x2, wallZ, mixedZ, bayZ, buses }
  }
  return { missing }
}

/** Every z of the outermost west wall over x1..x2 (min), or Infinity where there is no wall. */
function westWall(footprint: readonly Point[], x1: number, x2: number): number {
  let wallZ = Infinity
  for (let x = x1; x <= x2 + 1e-9; x += 1) {
    const out = crossingsAtX(footprint, x).filter((z) => z < 0)
    if (out.length > 0) wallZ = Math.min(wallZ, ...out)
  }
  return wallZ
}

/**
 * The TV compound (UEFA art. 36, REFERENCIAS.md §4): TV_DEPTH deep against the west wall, as long as
 * its area needs, first on the side of the middle bank away from the team area, then on the other side
 * past the team area. Never over a bank, the team area or the fence.
 */
export function tvArea(spec: PerimeterSpec, footprint: readonly Point[], banks: readonly TurnstileBank[], fence: readonly Point[] | null, team: Perimeter['team'], area: number): Perimeter['tv'] {
  if (isSunken(spec.site) && sunkenFill(spec.site) !== 'ground') return { missing: 'sunken' }
  const length = area / TV_DEPTH
  const middle = banks.find((bank) => Math.abs(bank.angle - (3 * Math.PI) / 2) < 1e-6)
  const reach = middle ? middle.width / 2 + CANOPY.over + TEAM.clear : TEAM.clear
  const placed = team && 'buses' in team ? team : null
  const starts = placed
    ? placed.x1 > 0
      ? [-reach - length, placed.x2 + TEAM.clear]
      : [reach, placed.x1 - TEAM.clear - length]
    : [-reach - length, reach]
  let missing: 'room' | 'wall' = 'wall'
  for (const x1 of starts) {
    const x2 = x1 + length
    const wallZ = westWall(footprint, x1, x2)
    if (!Number.isFinite(wallZ)) continue
    missing = 'room'
    const outZ = wallZ - TV_DEPTH
    const box: [number, number, number, number] = [x1, x2, outZ, wallZ]
    if (banks.some((bank) => overlaps(box, bankBox(bank)))) continue
    if (placed && overlaps(box, [placed.x1, placed.x2, placed.bayZ, placed.wallZ])) continue
    if (fence && [x1, x2].some((x) => Math.min(...crossingsAtX(fence, x)) > outZ - 1)) continue
    // The trucks square to the wall, their backs to it.
    const count = Math.floor((length - TV_TRUCK.gap) / (TV_TRUCK.width + TV_TRUCK.gap))
    const trucks: Point[] = Array.from({ length: count }, (_, k) => [
      x1 + TV_TRUCK.gap + TV_TRUCK.width / 2 + k * (TV_TRUCK.width + TV_TRUCK.gap),
      wallZ - 1 - TV_TRUCK.length / 2,
    ])
    return { x1, x2, wallZ, outZ, area, trucks }
  }
  return { missing }
}

/** Whether a point is inside a closed line (even-odd rule). */
function inside(polygon: readonly Point[], [x, z]: Point): boolean {
  let hit = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i]
    const [bx, bz] = polygon[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit
  }
  return hit
}

/** Distance from p to the segment a-b. */
function segmentDistance(p: Point, a: Point, b: Point): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}

/**
 * The VIP parking: spaces of STALL_WIDTH × STALL_DEPTH in double rows with a VIP_AISLE between them,
 * on a grid over the west half inside the fence line (drawn or not); a space is left out where it
 * would touch the stadium, a bank, the team or TV area, an exit ramp or a walkway from a gate (cars
 * and people apart, §4). The `needed` spaces nearest the middle of the west wall are kept.
 */
export function vipParking(
  spec: PerimeterSpec,
  footprint: readonly Point[],
  banks: readonly TurnstileBank[],
  walkways: readonly { angle: number; half: number }[],
  boxes: readonly [number, number, number, number][],
  needed: number,
): Perimeter['vip'] {
  if (isSunken(spec.site) && sunkenFill(spec.site) !== 'ground') return { missing: 'sunken', needed }
  const fence = fenceLine(spec)
  const radius = Math.hypot(STALL_WIDTH, STALL_DEPTH) / 2
  const ramps = spec.exits === 'ramps' ? exitAnchors(spec, 0).map((a) => [[a.x, a.z], [a.x + a.ux * (EXIT_REACH + a.reach), a.z + a.uz * (EXIT_REACH + a.reach)]] as [Point, Point]) : []
  const zMin = Math.min(...fence.map(([, z]) => z))
  const [xMin, xMax] = [Math.min(...fence.map(([x]) => x)), Math.max(...fence.map(([x]) => x))]
  const module = 2 * STALL_DEPTH + VIP_AISLE
  // The rows of spaces, the nearest the stadium first; in each row only runs of at least VIP_RUN free
  // spaces in a row (no lone spaces), the runs nearest the middle first.
  const wall = westWall(footprint, -1, 1)
  const targetZ = Number.isFinite(wall) ? wall : 0
  const rows: number[] = []
  for (let row = zMin + 1 + VIP_AISLE; row + 2 * STALL_DEPTH < 0; row += module) rows.push(row + STALL_DEPTH / 2, row + (3 * STALL_DEPTH) / 2)
  rows.sort((a, b) => Math.abs(a - targetZ) - Math.abs(b - targetZ))
  const isFree = (c: Point): boolean => {
    const [x, z] = c
    // The cheap checks first: walkways, banks, the other areas, ramps; then the fence and the wall.
    const onWalk = walkways.some(({ angle: w, half }) => {
      const along = x * Math.cos(w) + z * Math.sin(w)
      return along > 0 && Math.abs(-x * Math.sin(w) + z * Math.cos(w)) < half + radius
    })
    if (onWalk) return false
    const box: [number, number, number, number] = [x - STALL_WIDTH / 2, x + STALL_WIDTH / 2, z - STALL_DEPTH / 2, z + STALL_DEPTH / 2]
    if (banks.some((bank) => overlaps(box, bankBox(bank)))) return false
    if (boxes.some((r) => overlaps(box, [r[0] - VIP_CLEAR, r[1] + VIP_CLEAR, r[2] - VIP_CLEAR, r[3] + VIP_CLEAR]))) return false
    if (ramps.some(([from, to]) => segmentDistance(c, from, to) < RAMP_OUTER_RADIUS + radius + VIP_CLEAR)) return false
    const corners: Point[] = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [x + (sx * STALL_WIDTH) / 2, z + (sz * STALL_DEPTH) / 2] as Point))
    if (!corners.every((p) => inside(fence, p))) return false
    return Math.hypot(x, z) - radius >= (rayExit(footprint, Math.atan2(z, x)) ?? 0) + VIP_CLEAR
  }
  const free: Point[] = []
  for (const z of rows) {
    if (free.length >= needed) break
    const runs: Point[][] = []
    let run: Point[] = []
    for (let x = xMin + 1 + STALL_WIDTH / 2; x < xMax - 1; x += STALL_WIDTH) {
      if (isFree([x, z])) run.push([x, z])
      else if (run.length > 0) {
        runs.push(run)
        run = []
      }
    }
    if (run.length > 0) runs.push(run)
    const middle = (r: Point[]) => Math.abs((r[0][0] + r[r.length - 1][0]) / 2)
    for (const r of runs.filter((r) => r.length >= VIP_RUN).sort((a, b) => middle(a) - middle(b))) {
      // From the end nearest the middle of the side.
      const ordered = Math.abs(r[0][0]) <= Math.abs(r[r.length - 1][0]) ? r : [...r].reverse()
      for (const c of ordered) if (free.length < needed) free.push(c)
    }
  }
  return { stalls: free, needed }
}

type PerimeterSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'facade' | 'site' | 'surroundings' | 'exits' | 'towers' | 'operation'>

/** Where a ray from the field center at `angle` leaves a closed line (distance), or null. */
export function rayExit(polygon: readonly Point[], angle: number): number | null {
  const [dx, dz] = [Math.cos(angle), Math.sin(angle)]
  let best: number | null = null
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i]
    const [bx, bz] = polygon[(i + 1) % polygon.length]
    const [ex, ez] = [bx - ax, bz - az]
    const den = dx * ez - dz * ex
    if (Math.abs(den) < 1e-12) continue
    const t = (ax * ez - az * ex) / den
    const u = (ax * dz - az * dx) / den
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = best === null ? t : Math.max(best, t)
  }
  return best
}

/** A rounded rectangle around the center, as points (corners of radius r, a point every few degrees). */
function roundedRect(cx: number, cz: number, hx: number, hz: number, r: number): Point[] {
  const out: Point[] = []
  const radius = Math.min(r, hx, hz)
  const corners: [number, number, number][] = [
    [cx + hx - radius, cz + hz - radius, 0],
    [cx - hx + radius, cz + hz - radius, Math.PI / 2],
    [cx - hx + radius, cz - hz + radius, Math.PI],
    [cx + hx - radius, cz - hz + radius, (3 * Math.PI) / 2],
  ]
  for (const [x, z, start] of corners) {
    for (let k = 0; k <= 8; k++) {
      const a = start + (k / 8) * (Math.PI / 2)
      out.push([x + radius * Math.cos(a), z + radius * Math.sin(a)])
    }
  }
  return out
}

/** The line of the outer fence: inside the lot, else inside the plaza, else FENCE_FREE out from the stadium. */
export function fenceLine(spec: PerimeterSpec): Point[] {
  if (spec.site) {
    const e = lotEdges(spec.site)
    return roundedRect((e.north - e.south) / 2, (e.east - e.west) / 2, (e.north + e.south) / 2 - FENCE_INSET, (e.east + e.west) / 2 - FENCE_INSET, 0)
  }
  if (spec.surroundings?.elements?.includes('plaza')) {
    const reserved = reservedBox(spec)
    return roundedRect(0, 0, reserved.halfLength + PLAZA_WIDTH - FENCE_INSET, reserved.halfWidth + PLAZA_WIDTH - FENCE_INSET, PLAZA_CORNER)
  }
  const ext = stadiumExtents(spec)
  return roundedRect((ext.north - ext.south) / 2, (ext.east - ext.west) / 2, (ext.north + ext.south) / 2 + FENCE_FREE, (ext.east + ext.west) / 2 + FENCE_FREE, FENCE_FREE)
}

/** The 8 directions of the banks: the axes of the field and toward its corners. */
function bankAngles(field: StadiumSpec['field']): number[] {
  const diagonal = Math.atan2(field.width, field.length)
  return [0, diagonal, Math.PI / 2, Math.PI - diagonal, Math.PI, Math.PI + diagonal, (3 * Math.PI) / 2, 2 * Math.PI - diagonal]
}

/** `total` split into `parts` as evenly as possible (the first ones one more). */
function split(total: number, parts: number): number[] {
  return Array.from({ length: parts }, (_, i) => Math.floor(total / parts) + (i < total % parts ? 1 : 0))
}

/**
 * The last result for each spec object (the store never changes a spec in place, so the same object
 * means the same stadium): the feasibility panel and the scene ask for the same one on every edit.
 */
const CACHE = new WeakMap<object, { capacity: number; result: Perimeter }>()

/** The fence and the turnstile banks of a stadium of this capacity (none without spec.operation). */
export function perimeter(spec: PerimeterSpec, capacity: number): Perimeter {
  const cached = CACHE.get(spec)
  if (cached && cached.capacity === capacity) return cached.result
  const result = computePerimeter(spec, capacity)
  CACHE.set(spec, { capacity, result })
  return result
}

function computePerimeter(spec: PerimeterSpec, capacity: number): Perimeter {
  const out: Perimeter = { fence: null, panels: [], banks: [], turnstiles: 0, gates: [], exitWidth: 0, team: null, tv: null, vip: null }
  const operation = spec.operation
  if (!operation) return out
  const footprint = stadiumFootprint(spec)
  const lake = isSunken(spec.site) && sunkenFill(spec.site) === 'lake'
  const fence = operation.fence && !lake ? fenceLine(spec) : null
  out.fence = fence

  if (operation.turnstiles) {
    out.turnstiles = turnstilesNeeded(capacity)
    // A lake: one bank at the head of each footbridge, just past the lot.
    const BRIDGE_ANGLE = { north: 0, east: Math.PI / 2, south: Math.PI, west: (3 * Math.PI) / 2 }
    const angles = lake ? footbridges(spec).map((bridge) => BRIDGE_ANGLE[bridge.side]) : bankAngles(spec.field)
    const counts = split(out.turnstiles, angles.length)
    const heights = isSunken(spec.site) && sunkenFill(spec.site) === 'hill' ? hillHeights(spec, footprint) : null
    angles.forEach((angle, i) => {
      const count = counts[i]
      if (count === 0) return
      const wall = rayExit(footprint, angle) ?? 0
      let at: number
      if (lake) {
        at = (rayExit(lotSquare(spec), angle) ?? wall) + SIDEWALK_WIDTH / 2
      } else {
        // Past the foot of the hill, where there is one.
        let hill = 0
        if (heights) {
          const hit: Point = [wall * Math.cos(angle), wall * Math.sin(angle)]
          let nearest = 0
          footprint.forEach((p, k) => {
            if (Math.hypot(p[0] - hit[0], p[1] - hit[1]) < Math.hypot(footprint[nearest][0] - hit[0], footprint[nearest][1] - hit[1])) nearest = k
          })
          hill = heights[nearest] * HILL_RUN
        }
        at = wall + hill + TURNSTILE_SETBACK
        const limit = fence ? rayExit(fence, angle) : null
        if (limit !== null) at = Math.max(wall + TURNSTILE.length / 2 + 1, Math.min(at, limit - FENCE_ROOM - TURNSTILE.length / 2))
      }
      out.banks.push({ x: at * Math.cos(angle), z: at * Math.sin(angle), angle, count, width: count * TURNSTILE.pitch })
    })
  }

  if (operation.teamBuses) out.team = teamArea(spec, footprint, out.banks, fence)
  if (operation.tvAndVip) {
    const needs = operationNeeds(uefaCategory(spec.field, capacity))
    out.tv = tvArea(spec, footprint, out.banks, fence, out.team, needs.tvArea)
    // The walkways: from the stadium out to every entry and exit gate (as in the fence below).
    const entries = out.banks.length > 0 ? out.banks.map((b) => ({ angle: b.angle, half: b.width / 2 + OPENING_EXTRA })) : bankAngles(spec.field).map((angle) => ({ angle, half: OPENING_EXTRA }))
    const sorted = entries.map((e) => e.angle).sort((a, b) => a - b)
    const exitHalf = exitGateWidthNeeded(capacity) / sorted.length / 2 + FENCE_STEP / 2
    const exits = sorted.map((angle, i) => ({ angle: (angle + (i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI)) / 2, half: exitHalf }))
    const boxes: [number, number, number, number][] = []
    if (out.team && 'buses' in out.team) boxes.push([out.team.x1, out.team.x2, out.team.bayZ, out.team.wallZ])
    if (out.tv && 'trucks' in out.tv) boxes.push([out.tv.x1, out.tv.x2, out.tv.outZ, out.tv.wallZ])
    out.vip = vipParking(spec, footprint, out.banks, [...entries, ...exits], boxes, needs.vipSpaces)
  }

  if (fence) {
    // Openings where the rays of the banks (or, without turnstiles, of the 8 directions) cross the fence.
    const angles = out.banks.length > 0 ? out.banks.map((b) => b.angle) : bankAngles(spec.field)
    const at = (angle: number): Point => {
      const d = rayExit(fence, angle) ?? 0
      return [d * Math.cos(angle), d * Math.sin(angle)]
    }
    // Entry: the bank plus OPENING_EXTRA a side, never under the accessible gate of 1 m (FIGURES.accessibleGate).
    const openings: { point: Point; half: number; kind: 'entry' | 'exit' }[] = angles.map((angle, i) => ({
      point: at(angle),
      half: Math.max(FIGURES.accessibleGate / 2, (out.banks[i]?.width ?? 0) / 2 + OPENING_EXTRA),
      kind: 'entry',
    }))
    // Exits: one halfway between each two entries, their widths adding up to what the flow needs; half a
    // panel more a side, so the panels left open are never narrower than that.
    out.exitWidth = exitGateWidthNeeded(capacity)
    const sorted = [...angles].sort((a, b) => a - b)
    sorted.forEach((angle, i) => {
      const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI
      openings.push({ point: at((angle + next) / 2), half: out.exitWidth / sorted.length / 2 + FENCE_STEP / 2, kind: 'exit' })
    })
    for (let i = 0; i < fence.length; i++) {
      const a = fence[i]
      const b = fence[(i + 1) % fence.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n = Math.max(1, Math.round(length / FENCE_STEP))
      for (let k = 0; k < n; k++) {
        const from: Point = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
        const to: Point = [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]
        const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
        const open = openings.find((o) => Math.hypot(middle[0] - o.point[0], middle[1] - o.point[1]) < o.half)
        if (open) out.gates.push({ from, to, kind: open.kind })
        else out.panels.push({ from, to })
      }
    }
  }
  return out
}

/** The lot as a closed line (only called with a lot). */
function lotSquare(spec: PerimeterSpec): Point[] {
  const e = lotEdges(spec.site!)
  return [
    [e.north, e.east],
    [-e.south, e.east],
    [-e.south, -e.west],
    [e.north, -e.west],
  ]
}

/** Unit-box matrices (column-major, like the stairs): a box `w` along the direction θ, `h` up, `d` across. */
function writeBox(out: number[], theta: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const [c, s] = [Math.cos(theta), Math.sin(theta)]
  out.push(c * w, 0, s * w, 0, 0, h, 0, 0, -s * d, 0, c * d, 0, x, y, z, 1)
}

/** What the scene draws: fence panels and posts, gate leaves, turnstile cabinets, canopies over the banks. */
export interface PerimeterBoxes {
  panels: Float32Array
  /** Step 3: the bus bodies (club color), their window bands, the mixed zone block, the bay floor. */
  buses: Float32Array
  windows: Float32Array
  mixed: Float32Array
  bay: Float32Array
  /** Step 4: the TV trucks (white), their dishes, the low fence of the compound, the VIP stall lines and cars. */
  trucks: Float32Array
  dishes: Float32Array
  lowFence: Float32Array
  lines: Float32Array
  cars: Float32Array
  darkCars: Float32Array
  leaves: Float32Array
  posts: Float32Array
  cabinets: Float32Array
  canopies: Float32Array
}

const POST = 0.12
const PANEL = 0.05
const GATE_POST = 3
/** The mixed zone block, the bay paving and the canopy over the bus doors (a look; the canopy above the 4.4 m of a bus, CONTRAN 882). */
const MIXED_HEIGHT = 4
const BAY_FLOOR = 0.04
const BUS_CANOPY = 4.6
/** The low fence of the TV compound, the stall lines and a parked car (a look). */
const LOW_FENCE = 1.2
const LINE_Y = 0.03
const LINE_WIDTH = 0.12
const CAR = { length: 4.5, width: 1.8, height: 1.5 }
/** The canopy over a bank (a look). */
const CANOPY = { height: 3, thickness: 0.25, over: 1, column: 0.2 }

export function perimeterBoxes(p: Perimeter): PerimeterBoxes {
  const panels: number[] = []
  const leaves: number[] = []
  const posts: number[] = []
  const cabinets: number[] = []
  const canopies: number[] = []
  for (const { from, to } of p.panels) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const theta = Math.atan2(to[1] - from[1], to[0] - from[0])
    writeBox(panels, theta, (from[0] + to[0]) / 2, FENCE_HEIGHT / 2, (from[1] + to[1]) / 2, length, FENCE_HEIGHT, PANEL)
    writeBox(posts, theta, from[0], FENCE_HEIGHT / 2 + 0.05, from[1], POST, FENCE_HEIGHT + 0.1, POST)
  }
  // Each open leaf swings out of the fence on the hinge at its start, square to it (the fence runs
  // counterclockwise, so outward is to its right). Hinge posts a little taller (a look).
  for (const { from, to } of p.gates) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const [nx, nz] = [(to[1] - from[1]) / length, -(to[0] - from[0]) / length]
    writeBox(leaves, Math.atan2(nz, nx), from[0] + (nx * length) / 2, FENCE_HEIGHT / 2 + 0.05, from[1] + (nz * length) / 2, length, FENCE_HEIGHT, PANEL)
    writeBox(posts, 0, from[0], GATE_POST / 2, from[1], POST * 1.5, GATE_POST, POST * 1.5)
  }
  for (const bank of p.banks) {
    // Along the bank: square to the direction out from the stadium.
    const along = bank.angle + Math.PI / 2
    const [ax, az] = [Math.cos(along), Math.sin(along)]
    for (let k = 0; k <= bank.count; k++) {
      const s = -bank.width / 2 + k * TURNSTILE.pitch
      writeBox(cabinets, along, bank.x + ax * s, TURNSTILE.height / 2, bank.z + az * s, TURNSTILE.cabinet, TURNSTILE.height, TURNSTILE.length)
    }
    const [cw, cd] = [bank.width + 2 * CANOPY.over, TURNSTILE.length + 2 * CANOPY.over]
    writeBox(canopies, along, bank.x, CANOPY.height, bank.z, cw, CANOPY.thickness, cd)
    // Four columns hold the canopy up, just inside its corners.
    const [ox, oz] = [Math.cos(bank.angle), Math.sin(bank.angle)]
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        const [a, b] = [s * (cw / 2 - CANOPY.column), t * (cd / 2 - CANOPY.column)]
        writeBox(posts, along, bank.x + ax * a + ox * b, CANOPY.height / 2, bank.z + az * a + oz * b, CANOPY.column, CANOPY.height, CANOPY.column)
      }
    }
  }
  const buses: number[] = []
  const windows: number[] = []
  const mixed: number[] = []
  const bay: number[] = []
  const team = p.team && 'buses' in p.team ? p.team : null
  if (team) {
    const cx = (team.x1 + team.x2) / 2
    const length = team.x2 - team.x1
    // The mixed zone: a low block against the wall; the bay: darker paving; a canopy from the block over the bus doors.
    writeBox(mixed, 0, cx, MIXED_HEIGHT / 2, (team.wallZ + team.mixedZ) / 2, length - 2 * TEAM.gap, MIXED_HEIGHT, team.wallZ - team.mixedZ)
    writeBox(bay, 0, cx, BAY_FLOOR / 2, (team.mixedZ + team.bayZ) / 2, length, BAY_FLOOR, TEAM.bay)
    const reach = TEAM.bay / 2 - BUS.width / 2
    writeBox(canopies, 0, cx, BUS_CANOPY, team.mixedZ - reach / 2, length, CANOPY.thickness, reach)
    for (const x of [team.x1 + CANOPY.column, team.x2 - CANOPY.column]) {
      writeBox(posts, 0, x, BUS_CANOPY / 2, team.mixedZ - reach + CANOPY.column, CANOPY.column, BUS_CANOPY, CANOPY.column)
    }
    for (const [x, z] of team.buses) {
      writeBox(buses, 0, x, 0.4 + (BUS.height - 0.4) / 2, z, BUS.length, BUS.height - 0.4, BUS.width)
      writeBox(windows, 0, x, BUS.height - 1.1, z, BUS.length - 0.6, 1.1, BUS.width + 0.04)
      // Wheels and the dark shadow under the body.
      writeBox(windows, 0, x, 0.25, z, BUS.length - 1.5, 0.5, BUS.width - 0.2)
    }
  }
  const trucks: number[] = []
  const dishes: number[] = []
  const lowFence: number[] = []
  const lines: number[] = []
  const cars: number[] = []
  const darkCars: number[] = []
  const tv = p.tv && 'trucks' in p.tv ? p.tv : null
  if (tv) {
    const [cx, cz, length] = [(tv.x1 + tv.x2) / 2, (tv.wallZ + tv.outZ) / 2, tv.x2 - tv.x1]
    writeBox(bay, 0, cx, BAY_FLOOR / 2, cz, length, BAY_FLOOR, TV_DEPTH)
    // A low fence on the three sides away from the wall.
    writeBox(lowFence, 0, cx, LOW_FENCE / 2, tv.outZ, length, LOW_FENCE, PANEL)
    for (const x of [tv.x1, tv.x2]) writeBox(lowFence, Math.PI / 2, x, LOW_FENCE / 2, cz, TV_DEPTH, LOW_FENCE, PANEL)
    for (const [x, z] of tv.trucks) {
      writeBox(trucks, Math.PI / 2, x, 0.5 + (TV_TRUCK.height - 0.5) / 2, z, TV_TRUCK.length, TV_TRUCK.height - 0.5, TV_TRUCK.width)
      writeBox(windows, Math.PI / 2, x, 0.25, z, TV_TRUCK.length - 1.5, 0.5, TV_TRUCK.width - 0.2)
      // The dish on the roof, near the cab (the cab faces away from the wall).
      writeBox(dishes, Math.PI / 2, x, TV_TRUCK.height + 0.5, z - TV_TRUCK.length / 2 + 3, 1.8, 1, 0.2)
    }
  }
  const vip = p.vip && 'stalls' in p.vip ? p.vip : null
  if (vip) {
    vip.stalls.forEach(([x, z], k) => {
      // A painted line on each side of the space; a car in most of them (a look).
      for (const side of [-1, 1]) writeBox(lines, Math.PI / 2, x + (side * STALL_WIDTH) / 2, LINE_Y, z, STALL_DEPTH, 0.01, LINE_WIDTH)
      if (k % 4 !== 3) {
        writeBox(k % 2 === 0 ? cars : darkCars, Math.PI / 2, x, CAR.height / 2 + 0.15, z, CAR.length, CAR.height - 0.3, CAR.width)
        writeBox(windows, Math.PI / 2, x, 0.15, z, CAR.length - 1, 0.3, CAR.width - 0.2)
      }
    })
  }
  return { trucks: new Float32Array(trucks), dishes: new Float32Array(dishes), lowFence: new Float32Array(lowFence), lines: new Float32Array(lines), cars: new Float32Array(cars), darkCars: new Float32Array(darkCars), buses: new Float32Array(buses), windows: new Float32Array(windows), mixed: new Float32Array(mixed), bay: new Float32Array(bay), panels: new Float32Array(panels), leaves: new Float32Array(leaves), posts: new Float32Array(posts), cabinets: new Float32Array(cabinets), canopies: new Float32Array(canopies) }
}
