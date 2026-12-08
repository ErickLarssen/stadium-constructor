// Surroundings (phase 20): what is around the stadium. Step 1: the environment, which sets the
// ground around the stadium (color and kind: grass, sand, earth, pavement) and the tone of the
// sky. Pure functions: no React, no three.js (the scene turns the ground image into a texture).

import type { StadiumSpec } from './spec'

export type Environment = NonNullable<StadiumSpec['surroundings']>['environment']
export type EnvironmentChoice = 'none' | Environment

/** The kind of ground: how its texture is drawn. */
export type GroundKind = 'plain' | 'grass' | 'sand' | 'earth' | 'pavement'

/** The settings of the day sky (the parameters of drei's <Sky>). */
export interface SkyLook {
  /** Haze: higher = whiter, duller sky. */
  turbidity: number
  /** Blue of the sky: higher = deeper blue. */
  rayleigh: number
  /** Glow around the sun. */
  mieCoefficient: number
}

export interface EnvironmentLook {
  groundColor: string
  groundKind: GroundKind
  sky: SkyLook
  /**
   * The haze far away by day (step 2): the distant landscape fades into this color, close to the
   * sky at the horizon. Null = no haze (no surroundings).
   */
  fog: string | null
}

/** The haze starts and is complete at these distances from the camera (meters). */
export const FOG_NEAR = 1500
export const FOG_FAR = 7500

/** The default drei sky, as before phase 20. */
export const DEFAULT_SKY: SkyLook = { turbidity: 10, rayleigh: 0.5, mieCoefficient: 0.005 }

/** No surroundings: the neutral ground of before. */
export const NO_ENVIRONMENT: EnvironmentLook = { groundColor: '#7d7768', groundKind: 'plain', sky: DEFAULT_SKY, fog: null }

export const ENVIRONMENT_LOOKS: Record<Environment, EnvironmentLook> = {
  // Pavement, and a hazy sky over the city.
  city: { groundColor: '#85837d', groundKind: 'pavement', sky: { turbidity: 14, rayleigh: 0.4, mieCoefficient: 0.008 }, fog: '#c4c9cc' },
  // Green lawn, clear sky.
  park: { groundColor: '#4f8a3c', groundKind: 'grass', sky: { turbidity: 4, rayleigh: 0.8, mieCoefficient: 0.005 }, fog: '#c9d8e6' },
  // Drier, yellower grass.
  countryside: { groundColor: '#7f9147', groundKind: 'grass', sky: { turbidity: 3, rayleigh: 0.9, mieCoefficient: 0.004 }, fog: '#ccdae6' },
  // Warm sand, dusty pale sky.
  desert: { groundColor: '#d2b07a', groundKind: 'sand', sky: { turbidity: 18, rayleigh: 0.3, mieCoefficient: 0.01 }, fog: '#dcd3c2' },
  // Brown earth, deep blue sky of the heights.
  mountains: { groundColor: '#77694e', groundKind: 'earth', sky: { turbidity: 2, rayleigh: 1, mieCoefficient: 0.003 }, fog: '#c7d6e5' },
  // Light sand, bright sea sky.
  coast: { groundColor: '#cdbf98', groundKind: 'sand', sky: { turbidity: 2.5, rayleigh: 1.1, mieCoefficient: 0.004 }, fog: '#cbdbe8' },
}

export function environmentLook(spec: Pick<StadiumSpec, 'surroundings'>): EnvironmentLook {
  const environment = spec.surroundings?.environment
  return environment ? ENVIRONMENT_LOOKS[environment] : NO_ENVIRONMENT
}

/** Meters of ground covered by one tile of the ground texture (it repeats). */
export const GROUND_TILE = 32

/** A random-looking but fixed number in 0..1 for the integer point (i, j): the same on every computer. */
function hash(i: number, j: number, seed: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise that repeats every `period` cells (so the tile has no seam). */
function tiledNoise(x: number, y: number, period: number, seed: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = x - i
  const fy = y - j
  const at = (a: number, b: number) => hash(((a % period) + period) % period, ((b % period) + period) % period, seed)
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * sx
  const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx
  return top + (bottom - top) * sy
}

/**
 * The brightness of each pixel of one ground tile (`size` x `size`, repeating without seams):
 * 1 = the ground color, a little more or less for the variation of each kind of ground.
 */
export function groundShade(kind: GroundKind, size: number): Float32Array {
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const fine = hash(x, y, 7) - 0.5
      let shade = 1
      switch (kind) {
        case 'plain':
          break
        case 'grass':
          // Patches of lighter and darker grass, and blades.
          shade = 1 + (tiledNoise(u * 3, v * 3, 3, 1) - 0.5) * 0.16 + (tiledNoise(u * 12, v * 12, 12, 2) - 0.5) * 0.1 + fine * 0.1
          break
        case 'sand':
          // Soft ripples made by the wind, and grains.
          shade = 1 + Math.sin((v + (tiledNoise(u * 2, v * 2, 2, 2) - 0.5) * 0.3) * Math.PI * 2 * 24) * 0.04 + fine * 0.06
          break
        case 'earth':
          // Blotches of darker earth and small stones.
          shade = 1 + (tiledNoise(u * 3, v * 3, 3, 3) - 0.5) * 0.14 + (tiledNoise(u * 12, v * 12, 12, 4) - 0.5) * 0.1 + (hash(x, y, 11) > 0.97 ? 0.1 : 0) + fine * 0.06
          break
        case 'pavement':
          // Square slabs (16 per tile: 2 m) with darker joints.
          shade = (x % (size / 16) === 0 || y % (size / 16) === 0 ? 0.85 : 1) + (hash(Math.floor((x * 16) / size), Math.floor((y * 16) / size), 5) - 0.5) * 0.06 + fine * 0.04
          break
      }
      out[y * size + x] = shade
    }
  }
  return out
}
