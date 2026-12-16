// The two perimeters around the stadium (phase 33, step 1; REFERENCIAS.md §3 and §4, FIFA 5.1):
// - the outer one, a fence (search of people and vehicles), on the lot line, the edge of the
//   plaza, or FENCE_FREE out from the stadium; open where the public comes in;
// - step 2: entry gates in front of the turnstiles and exit gates of their own between them, as
//   wide as the exit flow needs (feasibility exitGateWidthNeeded), drawn as open swing leaves;
// - the inner one, the turnstiles (tickets), in 8 banks around the outside wall: one in the
//   middle of each side and one at each corner. Turnstiles are not exits (§4).
// Sunken stadium (phase 32): everything at street level. With a lake the water is the outer
// perimeter (no fence) and the turnstiles stand at the heads of the footbridges, on the sidewalk
// (SIDEWALK_WIDTH) just past the lot.
// Pure functions: no React, no three.js.

import { exitGateWidthNeeded, FIGURES, turnstilesNeeded } from './feasibility'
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
  const out: Perimeter = { fence: null, panels: [], banks: [], turnstiles: 0, gates: [], exitWidth: 0 }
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
  leaves: Float32Array
  posts: Float32Array
  cabinets: Float32Array
  canopies: Float32Array
}

const POST = 0.12
const PANEL = 0.05
const GATE_POST = 3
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
  return { panels: new Float32Array(panels), leaves: new Float32Array(leaves), posts: new Float32Array(posts), cabinets: new Float32Array(cabinets), canopies: new Float32Array(canopies) }
}
