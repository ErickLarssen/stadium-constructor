// The two perimeters around the stadium (phase 33, step 1; REFERENCIAS.md §3 and §4, FIFA 5.1):
// - the outer one, a fence (search of people and vehicles), on the lot line, the edge of the
//   plaza, or FENCE_FREE out from the stadium; open where the public comes in;
// - step 2: entry gates in front of the turnstiles and exit gates of their own between them, as
//   wide as the exit flow needs (feasibility exitGateWidthNeeded), drawn as open swing leaves;
// - step 3: the team bus bay and the mixed zone on the main (west) side, against the outside wall
//   (REFERENCIAS.md §4: FIFA 6.1, dressing rooms near the main stand), beside the turnstiles;
// - the inner one, the turnstiles (tickets), in 8 banks around the outside wall: one in the
//   middle of each side and one at each corner. Turnstiles are not exits (§4).
// Sunken stadium (phase 32): everything at street level. With a lake the water is the outer
// perimeter (no fence) and the turnstiles stand at the heads of the footbridges, on the sidewalk
// (SIDEWALK_WIDTH) just past the lot.
// Pure functions: no React, no three.js.

import { exitGateWidthNeeded, FIGURES, turnstilesNeeded } from './figures'
import { stadiumExtents } from './site'
import { lotEdges } from './siteCut'
import { HILL_RUN, SIDEWALK_WIDTH, sunkenFill } from './siteLimits'
import type { StadiumSpec } from './spec'
import { footbridges, hillHeights, isSunken, stadiumFootprint } from './sunkenSite'
import { PLAZA_CORNER, PLAZA_WIDTH, reservedBox } from './surroundingElements'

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
}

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

/** The fence and the turnstile banks of a stadium of this capacity (none without spec.operation). */
export function perimeter(spec: PerimeterSpec, capacity: number): Perimeter {
  const out: Perimeter = { fence: null, panels: [], banks: [], turnstiles: 0, gates: [], exitWidth: 0, team: null }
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
  return { buses: new Float32Array(buses), windows: new Float32Array(windows), mixed: new Float32Array(mixed), bay: new Float32Array(bay), panels: new Float32Array(panels), leaves: new Float32Array(leaves), posts: new Float32Array(posts), cabinets: new Float32Array(cabinets), canopies: new Float32Array(canopies) }
}
