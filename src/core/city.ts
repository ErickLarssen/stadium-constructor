// The city around the stadium (phase 34): a grid of blocks and streets between what is around the
// stadium (plaza, parking, lot, fence) and the distant landscape (core/landscape.ts, from
// LANDSCAPE_INNER on). Only in the "Cidade" environment. Pure functions: no React, no three.js.
//
// Step 1: the layout. Streets every CITY_PITCH meters on both axes, lined up with the field; the
// two axes are avenues (the width of the surroundings roads, which run along them). The blocks are
// what is left, each with a sidewalk ring; nothing crosses the core around the stadium.

import { LANDSCAPE_INNER } from './landscape'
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

export interface City {
  /** The box nothing of the city enters (stadium, plaza, parking, lot, fence, transport, margin). */
  core: Rect
  blocks: CityBlock[]
  roads: Rect[]
  marks: Mark[]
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
  return { core, blocks, roads, marks }
}
