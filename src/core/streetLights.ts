// Street lights (phase 39): poles along the streets and avenues of the city, in its squares, along the
// roads and parking lots of the surroundings, and around the stadium (its plaza, or the fence line
// without a plaza). The poles stand day and night; the scene lights their heads only at night.
// Pure functions: no React, no three.js.
//
// Sizes (REFERENCIAS.md §4, "Postes de iluminação"): road poles 8 to 10 m tall, spaced 2.5 to 3 times
// their height (Global Street Design Guide); pedestrian poles 3 to 4.5 m (manufacturers). Poles stand
// FURNITURE_OFF (0.50 m, §4) from the curb, as other street furniture.
import { buildCity, type CityBlock, AVENUE_SIDEWALK, SQUARE_PATH } from './city'
import { entrances, FURNITURE_OFF, LAMP } from './entrances'
import { FIGURES } from './figures'
import { RAMP_OUTER_RADIUS, rampCenter } from './exitRamps'
import { exitAnchors } from './exitAnchors'
import { fenceLine, OPENING_EXTRA, perimeter, rayExit } from './perimeter'
import { buildSurroundingElements, type Rect, STALL_DEPTH, STALL_WIDTH } from './surroundingElements'
import type { StadiumSpec } from './spec'

export type LampKind = 'road' | 'avenue' | 'walk'

/**
 * Each kind of pole: height (m), spacing between poles (m) and how far the arm reaches out over what it
 * lights (m). Road: 8 m (the low end of 8 to 10 m for narrow streets) every 3 heights; avenue: 10 m (the
 * high end) every 3 heights (§4, Global Street Design Guide). Walk: the pedestrian pole of the entrance
 * walkways (phase 36, 4.5 m every 15 m: 3.3 heights), the top of the 3 to 4.5 m range (§4). Arms: a look.
 */
export const LAMP_KINDS: Record<LampKind, { height: number; spacing: number; arm: number }> = {
  road: { height: 8, spacing: 24, arm: 1.5 },
  avenue: { height: 10, spacing: 30, arm: 2 },
  walk: { height: LAMP.height, spacing: LAMP.spacing, arm: 0.35 },
}

export interface Lamp {
  x: number
  z: number
  /** Where the head points (radians, toward (cos, sin) on the ground): over the road or the path it lights. */
  angle: number
  kind: LampKind
}

/** No pole this close to the trunk of a tree, a bench or another pole (a look). */
const TREE_CLEAR = 1.5
const LAMP_CLEAR = 4
/** Room kept from the bus bay, the TV compound, the VIP spaces, the ramps and the turnstiles (a look, as the furniture). */
const CLEAR = 1
/** Poles start this far from the corners of a block or a road (a look: out of the crossings). */
const CORNER = 5
/** Around the stadium: inside the outer edge of the plaza, or outside the fence line (a look). */
const PLAZA_INSET = 3
const FENCE_OUT = 2
/** How far a blocked pole may slide along its row, tried in this order (a look: about half the 9 m between street trees). */
const SLIDES = [0, 3, -3, 4.5, -4.5]

type Spec = StadiumSpec

/** Whether the stadium has its street lights (phase 39, step 3): on unless turned off. */
export function streetLightsOn(spec: Pick<StadiumSpec, 'lighting'>): boolean {
  return spec.lighting?.streetLights !== false
}

/** Evenly spread positions from `from` to `to`, about `spacing` apart, both ends included. */
function spread(from: number, to: number, spacing: number): number[] {
  if (to < from) return []
  const count = Math.max(1, Math.round((to - from) / spacing))
  return Array.from({ length: count + 1 }, (_, k) => from + ((to - from) * k) / count)
}

/** Points about `spacing` apart along a closed line, with the outward direction at each (unit). */
function alongLoop(loop: readonly [number, number][], spacing: number): { x: number; z: number; out: [number, number] }[] {
  const out: { x: number; z: number; out: [number, number] }[] = []
  // Counterclockwise or not: the outward side is the one away from the middle of the loop.
  const cx = loop.reduce((s, p) => s + p[0], 0) / loop.length
  const cz = loop.reduce((s, p) => s + p[1], 0) / loop.length
  let carry = 0
  for (let i = 0; i < loop.length; i++) {
    const [ax, az] = loop[i]
    const [bx, bz] = loop[(i + 1) % loop.length]
    const length = Math.hypot(bx - ax, bz - az)
    if (length < 1e-9) continue
    const [ux, uz] = [(bx - ax) / length, (bz - az) / length]
    for (let s = carry; s < length; s += spacing) {
      const [x, z] = [ax + ux * s, az + uz * s]
      let n: [number, number] = [uz, -ux]
      if (n[0] * (x - cx) + n[1] * (z - cz) < 0) n = [-uz, ux]
      out.push({ x, z, out: n })
    }
    carry = (((carry - length) % spacing) + spacing) % spacing
  }
  return out
}

/** A rounded rectangle (half sizes, corner radius) as a closed line. */
function roundedRect(hx: number, hz: number, radius: number): [number, number][] {
  const r = Math.max(0, Math.min(radius, hx, hz))
  const out: [number, number][] = []
  const corners: [number, number, number][] = [
    [hx - r, hz - r, 0],
    [-hx + r, hz - r, Math.PI / 2],
    [-hx + r, -hz + r, Math.PI],
    [hx - r, -hz + r, (3 * Math.PI) / 2],
  ]
  for (const [cx, cz, start] of corners) {
    for (let k = 0; k <= 4; k++) {
      const a = start + (k / 4) * (Math.PI / 2)
      out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r])
    }
  }
  return out
}

const inside = (r: Rect, x: number, z: number, margin = 0) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin

/** Distance from (x, z) to a closed line. */
function toLoop(loop: readonly [number, number][], x: number, z: number): number {
  let best = Infinity
  for (let i = 0; i < loop.length; i++) {
    const [ax, az] = loop[i]
    const [bx, bz] = loop[(i + 1) % loop.length]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / Math.max(1e-9, dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return best
}

/** The poles of the city streets: one row per local street, two along the avenues, all on the curb. */
function cityStreetPoles(blocks: readonly CityBlock[]): Lamp[] {
  const has = new Set(blocks.map((b) => `${b.cell[0]},${b.cell[1]}`))
  const out: Lamp[] = []
  for (const b of blocks) {
    const [i, j] = b.cell
    const sides = [
      { alongX: true, at: b.z0, inward: 1, walk: b.walk.z0, neighbor: `${i},${j - 1}`, low: true },
      { alongX: true, at: b.z1, inward: -1, walk: b.walk.z1, neighbor: `${i},${j + 1}`, low: false },
      { alongX: false, at: b.x0, inward: 1, walk: b.walk.x0, neighbor: `${i - 1},${j}`, low: true },
      { alongX: false, at: b.x1, inward: -1, walk: b.walk.x1, neighbor: `${i + 1},${j}`, low: false },
    ]
    for (const side of sides) {
      const avenue = side.walk >= AVENUE_SIDEWALK
      // A local street gets one row: from the block on its low side (z0 / x0 of the block beyond it),
      // or from this block when there is none beyond (the last street of the grid, or along the core).
      if (!avenue && !side.low && has.has(side.neighbor)) continue
      const kind: LampKind = avenue ? 'avenue' : 'road'
      const line = side.at + side.inward * FURNITURE_OFF
      const [from, to] = side.alongX ? [b.x0 + CORNER, b.x1 - CORNER] : [b.z0 + CORNER, b.z1 - CORNER]
      // The head points over the road: away from the block.
      const angle = side.alongX ? (side.inward > 0 ? -Math.PI / 2 : Math.PI / 2) : side.inward > 0 ? Math.PI : 0
      for (const s of spread(from, to, LAMP_KINDS[kind].spacing)) out.push({ x: side.alongX ? s : line, z: side.alongX ? line : s, angle, kind })
    }
  }
  return out
}

/** Pedestrian poles along the four straight paths of a square, beside them, swapping sides. */
function squarePoles(square: Rect): Lamp[] {
  const out: Lamp[] = []
  const [cx, cz] = [(square.x0 + square.x1) / 2, (square.z0 + square.z1) / 2]
  const off = SQUARE_PATH.width / 2 + FURNITURE_OFF
  for (const alongX of [true, false]) {
    const half = alongX ? (square.x1 - square.x0) / 2 : (square.z1 - square.z0) / 2
    for (const dir of [-1, 1]) {
      spread(SQUARE_PATH.middle / 2 + 2, half - 2, LAMP_KINDS.walk.spacing).forEach((d, k) => {
        const side = k % 2 === 0 ? 1 : -1
        const x = alongX ? cx + dir * d : cx + side * off
        const z = alongX ? cz + side * off : cz + dir * d
        // The head leans over the path.
        const angle = alongX ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0
        out.push({ x, z, angle, kind: 'walk' })
      })
    }
  }
  return out
}

/** Poles on both edges of a road of the surroundings, staggered (one edge starts half a spacing later). */
function roadPoles(road: Rect, kind: LampKind): Lamp[] {
  const out: Lamp[] = []
  const alongX = road.x1 - road.x0 >= road.z1 - road.z0
  const { spacing } = LAMP_KINDS[kind]
  const [from, to] = alongX ? [road.x0 + CORNER, road.x1 - CORNER] : [road.z0 + CORNER, road.z1 - CORNER]
  for (const [edge, outward, shift] of [
    [alongX ? road.z0 : road.x0, -1, 0],
    [alongX ? road.z1 : road.x1, 1, spacing / 2],
  ] as const) {
    const line = edge + outward * FURNITURE_OFF
    // Over the road: toward the other edge.
    const angle = alongX ? (outward < 0 ? Math.PI / 2 : -Math.PI / 2) : outward < 0 ? 0 : Math.PI
    for (let s = from + shift; s <= to; s += spacing) out.push({ x: alongX ? s : line, z: alongX ? line : s, angle, kind })
  }
  return out
}

/** Poles around a parking lot, just outside its edge, facing in. */
function lotPoles(lot: Rect): Lamp[] {
  const loop: [number, number][] = [
    [lot.x0 - FURNITURE_OFF, lot.z0 - FURNITURE_OFF],
    [lot.x1 + FURNITURE_OFF, lot.z0 - FURNITURE_OFF],
    [lot.x1 + FURNITURE_OFF, lot.z1 + FURNITURE_OFF],
    [lot.x0 - FURNITURE_OFF, lot.z1 + FURNITURE_OFF],
  ]
  return alongLoop(loop, LAMP_KINDS.road.spacing).map(({ x, z, out }) => ({ x, z, angle: Math.atan2(-out[1], -out[0]), kind: 'road' as const }))
}

/**
 * Every street light of the stadium and what is around it. Each pole keeps clear of the trees, the
 * benches, the roads and lots (when it does not light them), the bus bay, the TV compound, the VIP
 * spaces, the exit ramps, the turnstiles, the entrance walkways (they have their own poles, phase 36)
 * and the fence; and of the other poles (the first one placed stays).
 */
export function streetLights(spec: Spec, capacity: number): Lamp[] {
  if (!streetLightsOn(spec)) return []
  const city = buildCity(spec)
  const around = buildSurroundingElements(spec)
  const p = perimeter(spec, capacity)
  const fence = p.fence ?? fenceLine(spec)

  // Candidates, the most important first (the first of two poles too close together stays).
  const candidates: Lamp[] = []
  if (around.plaza) {
    const { halfLength, halfWidth, corner } = around.plaza
    const loop = roundedRect(halfLength - PLAZA_INSET, halfWidth - PLAZA_INSET, corner - PLAZA_INSET)
    for (const { x, z, out } of alongLoop(loop, LAMP_KINDS.walk.spacing)) candidates.push({ x, z, angle: Math.atan2(-out[1], -out[0]), kind: 'walk' })
  } else if (fence.length > 2) {
    for (const { x, z, out } of alongLoop(fence, LAMP_KINDS.walk.spacing))
      candidates.push({ x: x + out[0] * FENCE_OUT, z: z + out[1] * FENCE_OUT, angle: Math.atan2(out[1], out[0]), kind: 'walk' })
  }
  for (const road of around.roads) candidates.push(...roadPoles(road, 'avenue'))
  for (const lot of around.lots) candidates.push(...lotPoles(lot))
  if (city) {
    candidates.push(...cityStreetPoles(city.blocks))
    for (const square of city.squares) candidates.push(...squarePoles(square))
  }

  // What the poles keep clear of.
  const trees = [...around.trees, ...(city ? [...city.trees, ...city.minorTrees] : [])]
  const benches = city ? city.squares.flatMap((s) => s.benches) : []
  const roads = [...around.roads, ...(city ? city.roads : [])]
  const lots = around.lots
  const boxes: Rect[] = []
  if (p.team && 'buses' in p.team) boxes.push({ x0: p.team.x1, x1: p.team.x2, z0: Math.min(p.team.bayZ, p.team.wallZ), z1: Math.max(p.team.bayZ, p.team.wallZ) })
  if (p.tv && 'trucks' in p.tv) boxes.push({ x0: p.tv.x1, x1: p.tv.x2, z0: Math.min(p.tv.outZ, p.tv.wallZ), z1: Math.max(p.tv.outZ, p.tv.wallZ) })
  if (p.vip && 'stalls' in p.vip) for (const [x, z] of p.vip.stalls) boxes.push({ x0: x - STALL_WIDTH / 2, x1: x + STALL_WIDTH / 2, z0: z - STALL_DEPTH / 2, z1: z + STALL_DEPTH / 2 })
  const ramps = spec.exits === 'ramps' ? exitAnchors(spec).map(rampCenter) : []
  // The entrance walkways: a corridor along each bank's direction, from the bank out past the fence.
  const walkways = spec.operation?.entrances
    ? entrances(spec, capacity).portals.map((portal) => {
        const bank = p.banks[portal.bank]
        const start = Math.hypot(bank.x, bank.z)
        // Up to the gate (or where the walkway ends without a fence: about the fence line), and a little past.
        const end = (rayExit(fence, bank.angle) ?? start) + 3
        return { bank, start, end, half: Math.max(FIGURES.accessibleGate / 2, bank.width / 2 + OPENING_EXTRA) + 2 }
      })
    : []

  const blocked = (lamp: Lamp) => {
    const { x, z } = lamp
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < TREE_CLEAR)) return true
    if (benches.some((b) => Math.hypot(b.x - x, b.z - z) < TREE_CLEAR + b.width / 2)) return true
    // On a road or in a lot: never (the road and lot poles stand just outside them).
    if (roads.some((r) => inside(r, x, z)) || lots.some((r) => inside(r, x, z))) return true
    if (boxes.some((r) => inside(r, x, z, CLEAR))) return true
    if (ramps.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < RAMP_OUTER_RADIUS + CLEAR)) return true
    if (p.banks.some((b) => Math.hypot(b.x - x, b.z - z) < b.width / 2 + 3)) return true
    for (const { bank, start, end, half } of walkways) {
      const [ux, uz] = [Math.cos(bank.angle), Math.sin(bank.angle)]
      const along = x * ux + z * uz
      const across = Math.abs(-x * uz + z * ux)
      if (along > start - 3 && along < end && across < half) return true
    }
    if (fence.length > 2 && toLoop(fence, x, z) < CLEAR) return true
    return false
  }

  // A blocked pole may slide a little along its row (a tree or a bench in the way: a look).
  const placed: Lamp[] = []
  for (const lamp of candidates) {
    const [rx, rz] = [-Math.sin(lamp.angle), Math.cos(lamp.angle)]
    for (const slide of SLIDES) {
      const moved = { ...lamp, x: lamp.x + rx * slide, z: lamp.z + rz * slide }
      if (blocked(moved) || placed.some((o) => Math.hypot(o.x - moved.x, o.z - moved.z) < LAMP_CLEAR)) continue
      placed.push(moved)
      break
    }
  }
  return placed
}

/** Pieces of a pole (a look): the pole's width, the arm's thickness and the head (length along the arm, height, width). */
export const LAMP_PARTS = { pole: { road: 0.2, avenue: 0.24, walk: 0.14 }, arm: 0.1, head: { length: 0.7, height: 0.16, width: 0.32 } }
/**
 * The pool of light on the ground under each head (fake light: a soft disk, no real lamp). Its radius is
 * about the pole height, as the poles stand about 3 heights apart and the pools nearly touch (a look).
 */
export const POOL_RADIUS_PER_HEIGHT = 1.1
/** Just above the raised sidewalks of the city (15 cm curb, City.tsx) so the pools show on them too (a look). */
export const POOL_Y = 0.17

export interface LampMatrices {
  poles: Float32Array
  arms: Float32Array
  /** The heads: lit at night. */
  heads: Float32Array
  /** Flat squares (unit, lying on the ground) for the pools of light. */
  pools: Float32Array
}

/** A unit piece centered at (x, y, z), `w` along the direction `along` (radians, toward (cos, sin)), `h` up, `d` across. */
function piece(target: Float32Array, at: number, along: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const [c, s] = [Math.cos(along), Math.sin(along)]
  // Columns: the unit x axis goes to (c, 0, s)·w, y up·h, z to (-s, 0, c)·d.
  target.set([c * w, 0, s * w, 0, 0, h, 0, 0, -s * d, 0, c * d, 0, x, y, z, 1], at * 16)
}

/** The instance matrices of every pole, arm, head and pool (for unit boxes centered at their middle, and a unit flat square). */
export function lampMatrices(lamps: readonly Lamp[]): LampMatrices {
  const n = lamps.length
  const out: LampMatrices = { poles: new Float32Array(n * 16), arms: new Float32Array(n * 16), heads: new Float32Array(n * 16), pools: new Float32Array(n * 16) }
  const { head } = LAMP_PARTS
  lamps.forEach((lamp, k) => {
    const { height, arm } = LAMP_KINDS[lamp.kind]
    const width = LAMP_PARTS.pole[lamp.kind]
    const [ux, uz] = [Math.cos(lamp.angle), Math.sin(lamp.angle)]
    piece(out.poles, k, lamp.angle, lamp.x, height / 2, lamp.z, width, height, width)
    // The arm leaves the top of the pole toward what it lights; the head hangs at its end.
    piece(out.arms, k, lamp.angle, lamp.x + (ux * arm) / 2, height - LAMP_PARTS.arm / 2, lamp.z + (uz * arm) / 2, arm + width / 2, LAMP_PARTS.arm, LAMP_PARTS.arm)
    const [hx, hz] = [lamp.x + ux * arm, lamp.z + uz * arm]
    piece(out.heads, k, lamp.angle, hx, height - LAMP_PARTS.arm - head.height / 2, hz, head.length, head.height, head.width)
    const r = height * POOL_RADIUS_PER_HEIGHT
    piece(out.pools, k, 0, hx, POOL_Y, hz, 2 * r, 1, 2 * r)
  })
  return out
}
