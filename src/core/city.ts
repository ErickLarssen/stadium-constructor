// The city around the stadium (phase 34): a grid of blocks and streets between what is around the
// stadium (plaza, parking, lot, fence) and the distant landscape (core/landscape.ts, from
// LANDSCAPE_INNER on). Only in the "Cidade" environment. Pure functions: no React, no three.js.
//
// Step 1: the layout. Streets every CITY_PITCH meters on both axes, lined up with the field; the
// two axes are avenues (the width of the surroundings roads, which run along them). The blocks are
// what is left, each with a sidewalk ring; nothing crosses the core around the stadium.

import { BUILDING_COLORS, DOWNTOWN_AT, LANDSCAPE_INNER, type LandscapePiece, randomSequence } from './landscape'
import { fenceLine } from './perimeter'
import { DASH } from './siteStreets'
import type { StadiumSpec } from './spec'
import { buildSurroundingElements, type Mark, type Rect, ROAD_WIDTH } from './surroundingElements'
import { CITY_BUS, METRO, SHELTER, transport } from './transport'

/**
 * A local street: 8 m of road and a 2 m sidewalk on each side, 12 m in all (the minimum of a local
 * street in a municipal subdivision law; REFERENCIAS.md §4).
 */
export const CITY_STREET = { road: 8, sidewalk: 2 }
/** The avenues on the axes: the road of the surroundings (ROAD_WIDTH) and wider sidewalks, room for their trees (a look). */
export const AVENUE_SIDEWALK = 6
/** One block, sidewalks included, from road edge to road edge (a look; well under the longest block the laws allow, REFERENCIAS.md §4). */
export const CITY_BLOCK = 92
/** From one street axis to the next. */
export const CITY_PITCH = CITY_BLOCK + CITY_STREET.road
/** Free ground between the core around the stadium and the first blocks (a look). */
export const CITY_MARGIN = 12

/**
 * The fps budget of the city (phase 34, step 1), measured with the large stadium in the city with
 * everything on, at the high quality: about 90 fps (11 ms a frame) without the city. The phase is done
 * when it stays at 45 fps or more (ROADMAP); the city gets at most CITY_BUDGET.frameMs of the 22 ms a
 * frame has at 45 fps, and one draw call per kind of piece.
 */
export const CITY_BUDGET = { minFps: 45, frameMs: 8, drawCalls: 12 }

export interface CityBlock extends Rect {
  /** Sidewalk width on each side (wider along the avenues). */
  walk: { x0: number; x1: number; z0: number; z1: number }
}

/** One lot of a block (step 2) and its building: the body pieces (with windows) and what stands on the roof. */
export interface CityLot extends Rect {
  /** Toward the street it faces (unit, along x or z). */
  front: [number, number]
  bodies: LandscapePiece[]
  roofs: LandscapePiece[]
}

export interface City {
  /** The box nothing of the city enters (stadium, plaza, parking, lot, fence, transport, margin). */
  core: Rect
  blocks: CityBlock[]
  roads: Rect[]
  marks: Mark[]
  lots: CityLot[]
}

type CitySpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'surroundings'> &
  Partial<Pick<StadiumSpec, 'facade' | 'site' | 'exits' | 'towers' | 'operation'>>

/** Whether the line `k` (x or z = k · CITY_PITCH) is an avenue. */
const isAvenue = (k: number) => k === 0
/** Half the road width of line k. */
const roadHalf = (k: number) => (isAvenue(k) ? ROAD_WIDTH / 2 : CITY_STREET.road / 2)
/** Sidewalk of the blocks along line k. */
const walkOf = (k: number) => (isAvenue(k) ? AVENUE_SIDEWALK : CITY_STREET.sidewalk)

/** The box around everything the stadium already has around it. */
export function cityCore(spec: CitySpec): Rect {
  const around = buildSurroundingElements(spec)
  const xs: number[] = [around.reserved.halfLength, -around.reserved.halfLength]
  const zs: number[] = [around.reserved.halfWidth, -around.reserved.halfWidth]
  if (around.plaza) {
    xs.push(around.plaza.halfLength, -around.plaza.halfLength)
    zs.push(around.plaza.halfWidth, -around.plaza.halfWidth)
  }
  for (const lot of around.lots) {
    xs.push(lot.x0, lot.x1)
    zs.push(lot.z0, lot.z1)
  }
  if (spec.operation) {
    for (const [x, z] of fenceLine(spec)) {
      xs.push(x)
      zs.push(z)
    }
    const t = transport(spec as Parameters<typeof transport>[0])
    if (t) {
      // The metro entrance and the stop with its bus (a square around each, whatever its turn).
      const reach = Math.max(METRO.length, METRO.opening) / 2 + 2
      xs.push(t.metro.x - reach, t.metro.x + reach)
      zs.push(t.metro.z - reach, t.metro.z + reach)
      if (t.stop) {
        const r = Math.max(SHELTER.length, CITY_BUS.length) / 2 + 6
        xs.push(t.stop.x - r, t.stop.x + r)
        zs.push(t.stop.z - r, t.stop.z + r)
      }
    }
  }
  return { x0: Math.min(...xs) - CITY_MARGIN, x1: Math.max(...xs) + CITY_MARGIN, z0: Math.min(...zs) - CITY_MARGIN, z1: Math.max(...zs) + CITY_MARGIN }
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1
/** Whether the rectangle is inside the circle where the landscape starts. */
const insideRing = (r: Rect) => [r.x0, r.x1].every((x) => [r.z0, r.z1].every((z) => Math.hypot(x, z) <= LANDSCAPE_INNER))

/** The city around the stadium, or null outside the "Cidade" environment. */
export function buildCity(spec: CitySpec): City | null {
  if (spec.surroundings?.environment !== 'city') return null
  const core = cityCore(spec)
  const n = Math.ceil(LANDSCAPE_INNER / CITY_PITCH)
  const blocks: CityBlock[] = []
  const has = new Set<string>()
  for (let i = -n; i < n; i++) {
    for (let j = -n; j < n; j++) {
      // Between the lines i and i + 1 (x) and j and j + 1 (z), from road edge to road edge.
      const block = {
        x0: i * CITY_PITCH + roadHalf(i),
        x1: (i + 1) * CITY_PITCH - roadHalf(i + 1),
        z0: j * CITY_PITCH + roadHalf(j),
        z1: (j + 1) * CITY_PITCH - roadHalf(j + 1),
        walk: { x0: walkOf(i), x1: walkOf(i + 1), z0: walkOf(j), z1: walkOf(j + 1) },
      }
      if (overlaps(block, core) || !insideRing(block)) continue
      blocks.push(block)
      has.add(`${i},${j}`)
    }
  }
  // Without the surroundings streets, the avenues are the city's; with them, they are already drawn.
  const avenuesDrawn = spec.surroundings?.elements?.includes('streets') ?? false
  const roads: Rect[] = []
  const marks: Mark[] = []
  const line = (k: number) => k * CITY_PITCH
  // Next to the cell c of line k (along x: blocks (c, k - 1) and (c, k); along z: (k - 1, c) and (k, c)).
  const beside = (alongX: boolean, k: number, c: number) =>
    alongX ? has.has(`${c},${k - 1}`) || has.has(`${c},${k}`) : has.has(`${k - 1},${c}`) || has.has(`${k},${c}`)
  const dashes = (alongX: boolean, k: number, c: number) => {
    const s0 = line(c) + roadHalf(c) + 3
    const s1 = line(c + 1) - roadHalf(c + 1) - 3
    for (let s = s0; s + DASH.length <= s1; s += DASH.length + DASH.gap) {
      const mid = s + DASH.length / 2
      marks.push(alongX ? { x: mid, z: line(k), along: DASH.length, across: DASH.width } : { x: line(k), z: mid, along: DASH.width, across: DASH.length })
    }
  }
  // Along x: one road per run of cells, through its crossings.
  for (let k = -n; k <= n; k++) {
    let from: number | null = null
    for (let c = -n; c <= n; c++) {
      const next = c < n && beside(true, k, c)
      if (next && from === null) from = c
      if (next && !(isAvenue(k) && avenuesDrawn)) dashes(true, k, c)
      if (!next && from !== null) {
        if (!(isAvenue(k) && avenuesDrawn)) roads.push({ x0: line(from) - roadHalf(from), x1: line(c) + roadHalf(c), z0: line(k) - roadHalf(k), z1: line(k) + roadHalf(k) })
        from = null
      }
    }
  }
  // Along z: one piece per cell, between the crossings, and the crossings no road along x covers.
  const covered = (x: number, z: number) => roads.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || (avenuesDrawn && z === 0)
  const crossings = new Set<string>()
  for (let k = -n; k <= n; k++) {
    if (isAvenue(k) && avenuesDrawn) continue
    for (let c = -n; c < n; c++) {
      if (!beside(false, k, c)) continue
      roads.push({ x0: line(k) - roadHalf(k), x1: line(k) + roadHalf(k), z0: line(c) + roadHalf(c), z1: line(c + 1) - roadHalf(c + 1) })
      dashes(false, k, c)
      for (const e of [c, c + 1]) crossings.add(`${k},${e}`)
    }
  }
  for (const key of crossings) {
    const [k, e] = key.split(',').map(Number)
    if (!covered(line(k), line(e))) roads.push({ x0: line(k) - roadHalf(k), x1: line(k) + roadHalf(k), z0: line(e) - roadHalf(e), z1: line(e) + roadHalf(e) })
  }
  return { core, blocks, roads, marks, lots: blocks.flatMap(blockLots) }
}

// Step 2: lots and buildings.

/**
 * A lot: at least 5 m of front and 125 m² (Lei 6.766/79, art. 4, II; REFERENCIAS.md §4). The city's
 * lots are wider (a look): CITY_LOT.front is the range of their fronts, depth how far they go into the block.
 */
export const CITY_LOT = { minFront: 5, minArea: 125, front: [12, 28] as [number, number], depth: 30 }
/** One floor: the same 3.5 m as the windows of the building material (scene/buildingMaterial.ts). */
export const FLOOR_HEIGHT = 3.5
/**
 * The building types (a look; the front setback is set by each city's zoning, there is no single norm):
 * setback from the sidewalk, free on each side, free at the back, and floors.
 */
export const BUILDING_TYPES = {
  house: { setback: 4, side: 1.5, back: 8, floors: [1, 2] as [number, number] },
  row: { setback: 0, side: 0, back: 6, floors: [3, 8] as [number, number] },
  tower: { setback: 3, side: 3, back: 4, floors: [9, 30] as [number, number] },
}
/** Towers only where the city has risen at least this much (cityRise; a look). */
export const TOWER_RISE = 0.15
/** Floors of the base under a tower, and how far the tower stands in from its edges (a look). */
export const PODIUM = { floors: 2, inset: 3 }
/** On the roofs: a water tank and, on the taller ones, the lift machine room (a look). */
export const WATER_TANK = { size: 3, height: 2 }
export const MACHINE_ROOM = { width: 4, depth: 5, height: 3 }
const ROOF_COLOR = '#cfccc4'

/** How tall the city may be at (x, z): low beside the stadium, rising with the distance and toward downtown. 0..1. */
export function cityRise(x: number, z: number): number {
  const far = Math.min(1, Math.max(0, (Math.hypot(x, z) - 250) / 350))
  const d = Math.hypot(...DOWNTOWN_AT)
  const toward = Math.max(0, (x * DOWNTOWN_AT[0] + z * DOWNTOWN_AT[1]) / (Math.hypot(x, z) * d || 1))
  return far * (0.35 + 0.65 * toward)
}

/** Splits a length into fronts within CITY_LOT.front (the last one takes the rest, or joins the one before). */
function fronts(length: number, random: () => number): number[] {
  const [min, max] = CITY_LOT.front
  const out: number[] = []
  let left = length
  while (left > max) {
    const w = min + (max - min) * random()
    if (left - w < min) break
    out.push(w)
    left -= w
  }
  out.push(left)
  return out
}

/** The lots of a block: rows along its four sides (the ones along x run to the corners), the middle left free. */
function blockLots(block: CityBlock): CityLot[] {
  const inner = { x0: block.x0 + block.walk.x0, x1: block.x1 - block.walk.x1, z0: block.z0 + block.walk.z0, z1: block.z1 - block.walk.z1 }
  // The same block always gets the same city (seeded by where it is).
  const random = randomSequence(Math.round(block.x0 * 7919 + block.z0 * 104729) >>> 0)
  const depth = Math.min(CITY_LOT.depth, (Math.min(inner.x1 - inner.x0, inner.z1 - inner.z0) - 2) / 2)
  const lots: CityLot[] = []
  // Facing -z and +z: along x, full length.
  for (const side of [-1, 1] as const) {
    let x = inner.x0
    for (const w of fronts(inner.x1 - inner.x0, random)) {
      const rect = side < 0 ? { x0: x, x1: x + w, z0: inner.z0, z1: inner.z0 + depth } : { x0: x, x1: x + w, z0: inner.z1 - depth, z1: inner.z1 }
      lots.push(building(rect, [0, side], random))
      x += w
    }
  }
  // Facing -x and +x: between the rows above.
  for (const side of [-1, 1] as const) {
    let z = inner.z0 + depth
    for (const w of fronts(inner.z1 - inner.z0 - 2 * depth, random)) {
      const rect = side < 0 ? { x0: inner.x0, x1: inner.x0 + depth, z0: z, z1: z + w } : { x0: inner.x1 - depth, x1: inner.x1, z0: z, z1: z + w }
      lots.push(building(rect, [side, 0], random))
      z += w
    }
  }
  return lots
}

/** The building of a lot, set back from its front street. */
function building(lot: Rect, front: [number, number], random: () => number): CityLot {
  const alongX = front[0] === 0
  const width = alongX ? lot.x1 - lot.x0 : lot.z1 - lot.z0
  const cx = (lot.x0 + lot.x1) / 2
  const cz = (lot.z0 + lot.z1) / 2
  const rise = cityRise(cx, cz)
  const roll = random()
  // Towers need a wide lot; houses only where the city is low.
  const kind = width >= 20 && rise >= TOWER_RISE && roll < 0.6 * rise ? 'tower' : roll > 0.55 + 0.45 * rise ? 'house' : 'row'
  const type = BUILDING_TYPES[kind]
  const [f0, f1] = type.floors
  // Beside the stadium the rows stay at 3 or 4 floors; they reach 8 as the city rises.
  const top = kind === 'tower' ? Math.round(f0 + (f1 - f0) * rise) : kind === 'row' ? Math.round(f0 + (f1 - f0) * Math.min(1, 0.2 + 1.6 * rise)) : f1
  const floors = Math.max(f0, Math.round(f0 + (top - f0) * Math.pow(random(), 1.5)))
  const color = BUILDING_COLORS[Math.floor(random() * BUILDING_COLORS.length)]
  // The footprint, in the lot's frame: u along the street, v from the street inward.
  const depthAll = alongX ? lot.z1 - lot.z0 : lot.x1 - lot.x0
  const u0 = type.side
  const u1 = width - type.side
  const v0 = type.setback
  const v1 = Math.max(v0 + 8, depthAll - type.back - random() * 4)
  const piece = (a0: number, a1: number, b0: number, b1: number, y: number, height: number, c: string): LandscapePiece => {
    // From the lot frame to the world: v grows away from the street (against front).
    const [x0, x1] = alongX ? [lot.x0 + a0, lot.x0 + a1] : front[0] > 0 ? [lot.x1 - b1, lot.x1 - b0] : [lot.x0 + b0, lot.x0 + b1]
    const [z0, z1] = alongX ? (front[1] > 0 ? [lot.z1 - b1, lot.z1 - b0] : [lot.z0 + b0, lot.z0 + b1]) : [lot.z0 + a0, lot.z0 + a1]
    return { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, width: x1 - x0, height, depth: z1 - z0, angle: 0, color: c }
  }
  const bodies: LandscapePiece[] = []
  const roofs: LandscapePiece[] = []
  let roof: [number, number, number, number, number]
  if (kind === 'tower') {
    const base = PODIUM.floors * FLOOR_HEIGHT
    bodies.push(piece(u0, u1, v0, v1, 0, base, color))
    const i = PODIUM.inset
    bodies.push(piece(u0 + i, u1 - i, v0 + i, v1 - i, base, (floors - PODIUM.floors) * FLOOR_HEIGHT, color))
    roof = [u0 + i, u1 - i, v0 + i, v1 - i, floors * FLOOR_HEIGHT]
  } else {
    bodies.push(piece(u0, u1, v0, v1, 0, floors * FLOOR_HEIGHT, color))
    roof = [u0, u1, v0, v1, floors * FLOOR_HEIGHT]
  }
  // On the roof, toward the back: a water tank on most, the machine room on the ones with a lift (5 floors or more).
  const [a0, a1, b0, b1, y] = roof
  const s = WATER_TANK.size
  if (a1 - a0 > s + 2 && b1 - b0 > s + 2 && random() < 0.8) {
    const a = a0 + 1 + (a1 - a0 - s - 2) * random()
    roofs.push(piece(a, a + s, b1 - 1 - s, b1 - 1, y, WATER_TANK.height, ROOF_COLOR))
  }
  if (floors >= 5 && a1 - a0 > MACHINE_ROOM.width + 2 && b1 - b0 > MACHINE_ROOM.depth + s + 4) {
    const a = (a0 + a1 - MACHINE_ROOM.width) / 2
    const b = (b0 + b1 - MACHINE_ROOM.depth) / 2 - s / 2
    roofs.push(piece(a, a + MACHINE_ROOM.width, b, b + MACHINE_ROOM.depth, y, MACHINE_ROOM.height, ROOF_COLOR))
  }
  return { ...lot, front, bodies, roofs }
}
