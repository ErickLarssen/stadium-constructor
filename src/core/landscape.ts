// The distant landscape (phase 20, step 2): a ring of scenery on the horizon, around the
// stadium, for each environment: buildings (city), mountain ranges, dunes, the sea (coast),
// trees and low hills. Pure functions: no React, no three.js (the scene draws every kind of
// piece with one InstancedMesh).
//
// Everything starts LANDSCAPE_INNER meters from the center of the field, beyond the farthest
// zoom of the camera and the elements around the stadium (step 3), so nothing crosses the
// stadium. The positions come from a fixed calculation (a seeded random sequence): whoever
// opens the link sees exactly the same landscape.

import type { Environment } from './surroundings'

/** Where the landscape starts, meters from the center of the field. */
export const LANDSCAPE_INNER = 600
/** On the coast, the sea starts this far east of the center (+z, opposite the main side). */
export const SEA_START = 700

/**
 * One piece of the landscape: a unit shape (base on the ground, centered) moved to (x, y, z),
 * turned `angle` around the vertical and stretched to width (x) x height x depth (z).
 */
export interface LandscapePiece {
  x: number
  y: number
  z: number
  width: number
  height: number
  depth: number
  angle: number
  color: string
}

export interface Landscape {
  /** Boxes with windows (lit at night). */
  buildings: LandscapePiece[]
  /** Boxes without windows (rocky mesas of the desert). */
  blocks: LandscapePiece[]
  /** Cones: mountains (and their snow caps). */
  peaks: LandscapePiece[]
  /** Half-domes: dunes and low hills. */
  domes: LandscapePiece[]
  trunks: LandscapePiece[]
  /** Leafy tree tops (spheres) and pine tops (cones). */
  roundCrowns: LandscapePiece[]
  pineCrowns: LandscapePiece[]
  /** z where the sea starts (coast), or null. */
  seaStart: number | null
}

/** A seeded random sequence in 0..1 (mulberry32): the same numbers every time. */
export function randomSequence(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SEEDS: Record<Environment, number> = { city: 11, park: 23, countryside: 37, desert: 41, mountains: 53, coast: 67 }

type Random = () => number
const between = (random: Random, a: number, b: number) => a + (b - a) * random()
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]

/** A random point of the ring between radii `inner` and `outer` (spread evenly over the area). */
function ringPoint(random: Random, inner: number, outer: number): [number, number] {
  const r = Math.sqrt(between(random, inner * inner, outer * outer))
  const a = random() * Math.PI * 2
  return [r * Math.cos(a), r * Math.sin(a)]
}

const empty = (): Landscape => ({ buildings: [], blocks: [], peaks: [], domes: [], trunks: [], roundCrowns: [], pineCrowns: [], seaStart: null })

/** Whether (x, z) is free for a piece of `size` meters: out of the inner circle and, on the coast, out of the sea. */
function free(x: number, z: number, size: number, seaStart: number | null): boolean {
  if (Math.hypot(x, z) - size / 2 < LANDSCAPE_INNER) return false
  return seaStart === null || z + size / 2 < seaStart - 40
}

export const BUILDING_COLORS = ['#a8a49b', '#8f939a', '#c2b8a3', '#7d8a99', '#b0a597', '#6f7884', '#d0cbc0']
const LEAF_COLORS = ['#3f6f2e', '#4a7a34', '#36632a', '#557f3a']
const PINE_COLORS = ['#2f5530', '#2a4c2c', '#355c33']
const TRUNK_COLOR = '#5b4632'

/** Where the tall towers of the city are (downtown, far toward -x, -z); the city around the stadium (core/city.ts) rises toward it too. */
export const DOWNTOWN_AT: [number, number] = [-1500, -1100]

/**
 * A city on a grid of blocks (70 m): in each block, maybe one building. Downtown (one
 * direction, far) has the towers.
 */
function addBuildings(out: Landscape, random: Random, share: number, outer: number, heights: [number, number], downtown: boolean, inner = 0) {
  const block = 70
  for (let i = -Math.ceil(outer / block); i <= Math.ceil(outer / block); i++) {
    for (let j = -Math.ceil(outer / block); j <= Math.ceil(outer / block); j++) {
      const roll = random()
      const x = i * block + between(random, -8, 8)
      const z = j * block + between(random, -8, 8)
      const width = between(random, 22, 50)
      const depth = between(random, 22, 50)
      const tall = random()
      const color = pick(random, BUILDING_COLORS)
      if (roll > share || Math.hypot(x, z) > outer || Math.hypot(x, z) - Math.max(width, depth) * 0.75 < inner || !free(x, z, Math.max(width, depth) * 1.5, out.seaStart)) continue
      // Mostly low and mid-rise; a few towers, more of them downtown.
      const near = downtown ? Math.max(0, 1 - Math.hypot(x - DOWNTOWN_AT[0], z - DOWNTOWN_AT[1]) / 900) : 0
      const height = heights[0] + (heights[1] - heights[0]) * Math.pow(tall, 3 - 2 * near) * (0.6 + 0.8 * near)
      out.buildings.push({ x, y: 0, z, width, depth, height, angle: 0, color })
    }
  }
}

/** Trees in clumps: `clumps` groups of about `perClump` trees, between radii inner and outer. */
function addTrees(out: Landscape, random: Random, clumps: number, perClump: number, inner: number, outer: number, kind: 'round' | 'pine') {
  for (let c = 0; c < clumps; c++) {
    const [cx, cz] = ringPoint(random, inner, outer)
    const count = Math.round(perClump * between(random, 0.5, 1.5))
    for (let t = 0; t < count; t++) {
      const r = 70 * Math.sqrt(random())
      const a = random() * Math.PI * 2
      const x = cx + r * Math.cos(a)
      const z = cz + r * Math.sin(a)
      const height = kind === 'pine' ? between(random, 12, 26) : between(random, 8, 17)
      const crown = kind === 'pine' ? height * between(random, 0.35, 0.45) : height * between(random, 0.55, 0.75)
      const color = pick(random, kind === 'pine' ? PINE_COLORS : LEAF_COLORS)
      if (!free(x, z, crown, out.seaStart)) continue
      const trunk = height * 0.35
      out.trunks.push({ x, y: 0, z, width: crown * 0.12, depth: crown * 0.12, height: trunk + 1, angle: 0, color: TRUNK_COLOR })
      const top = { x, y: trunk, z, width: crown, depth: crown, height: height - trunk, angle: random() * Math.PI, color }
      ;(kind === 'pine' ? out.pineCrowns : out.roundCrowns).push(top)
    }
  }
}

/** Domes (dunes or hills): `count` of them between radii inner and outer. */
function addDomes(out: Landscape, random: Random, count: number, inner: number, outer: number, width: [number, number], height: [number, number], colors: readonly string[]) {
  for (let k = 0; k < count; k++) {
    const [x, z] = ringPoint(random, inner, outer)
    const w = between(random, ...width)
    const stretch = between(random, 1, 2.2)
    const h = between(random, ...height)
    const angle = random() * Math.PI
    const color = pick(random, colors)
    if (!free(x, z, w * stretch, out.seaStart)) continue
    out.domes.push({ x, y: 0, z, width: w * stretch, depth: w, height: h, angle, color })
  }
}

/** Mountain ranges far away; the tallest have snow on top. */
function addMountains(out: Landscape, random: Random, count: number) {
  for (let k = 0; k < count; k++) {
    const [x, z] = ringPoint(random, 2600, 5600)
    const width = between(random, 700, 1900)
    const height = between(random, 250, 950)
    const angle = random() * Math.PI
    const color = pick(random, ['#6d7262', '#5f6a58', '#7a7566', '#646b60'])
    out.peaks.push({ x, y: 0, z, width, depth: width * between(random, 0.7, 1.1), height, angle, color })
    if (height > 650) {
      // The top 28% of the cone, a little bigger so it covers the rock.
      const cap = 0.28
      const last = out.peaks[out.peaks.length - 1]
      out.peaks.push({ ...last, y: height * (1 - cap) - 0.5, width: last.width * cap * 1.03, depth: last.depth * cap * 1.03, height: height * cap + 0.5, color: '#eef1f4' })
    }
  }
}

/**
 * The landscape of an environment. `amount` scales how many pieces (1 = all; the low graphics
 * quality uses less).
 */
export function buildLandscape(environment: Environment | undefined, amount = 1): Landscape {
  const out = empty()
  if (!environment) return out
  const random = randomSequence(SEEDS[environment])
  const n = (count: number) => Math.max(1, Math.round(count * amount))
  switch (environment) {
    case 'city':
      addBuildings(out, random, 0.3 * amount, 2800, [12, 160], true, CITY_OUTSKIRTS)
      addTrees(out, random, n(25), 10, CITY_OUTSKIRTS, 2400, 'round')
      break
    case 'park':
      addTrees(out, random, n(140), 18, LANDSCAPE_INNER, 3200, 'round')
      addDomes(out, random, n(40), 3200, 5600, [500, 1200], [25, 80], ['#5d8a45', '#6a9150', '#557f40'])
      break
    case 'countryside':
      addTrees(out, random, n(45), 8, LANDSCAPE_INNER, 3000, 'round')
      addDomes(out, random, n(70), 1500, 5600, [400, 1200], [20, 90], ['#8a9a50', '#7f9147', '#97a35c'])
      break
    case 'desert':
      addDomes(out, random, n(420), 650, 5200, [80, 260], [14, 55], ['#d8b47c', '#cfa86f', '#e0bf8b'])
      for (let k = 0; k < n(14); k++) {
        const [x, z] = ringPoint(random, 3400, 5600)
        const width = between(random, 180, 500)
        out.blocks.push({ x, y: 0, z, width, depth: width * between(random, 0.5, 1), height: between(random, 50, 150), angle: random() * Math.PI, color: '#b0714a' })
      }
      break
    case 'mountains':
      addMountains(out, random, n(90))
      addTrees(out, random, n(70), 16, LANDSCAPE_INNER, 2500, 'pine')
      break
    case 'coast':
      out.seaStart = SEA_START
      addBuildings(out, random, 0.12 * amount, 2400, [8, 45], false)
      addTrees(out, random, n(40), 10, LANDSCAPE_INNER, 2600, 'round')
      addDomes(out, random, n(30), 3000, 5600, [500, 1200], [40, 140], ['#6f8a5a', '#7a9064'])
      break
  }
  return out
}

/**
 * In the "Cidade" environment, the outskirts of the city around the stadium (core/city.ts
 * cityOutskirts, phase 34 step 4) reach out to here; the landscape's own buildings and trees start
 * past it (a look).
 */
export const CITY_OUTSKIRTS = 1400

/** How many pieces of landscape the low graphics quality keeps. */
export const LOW_QUALITY_AMOUNT = 0.4
