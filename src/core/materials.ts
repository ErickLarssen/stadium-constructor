// Realistic materials for photo mode (phase 38, step 1): how rough (matte or polished) and how metallic
// each surface of the stadium is, and the small textures made by code that break the flat look (the
// pores of concrete, the grain of asphalt, the weave of a roof membrane). The editor keeps its plain
// materials; only photo mode uses these. Pure functions: no React, no three.js.
//
// Numbers: REFERENCIAS.md §7, "Materiais (PBR)". Metals have metalness 1 and everything else 0 (the
// usual rule of physically based materials: no values in between). Roughness of plastic and glass from
// published tables; of concrete, asphalt, membrane, grass and paint: a look (no table found).
import { randomSequence } from './landscape'

export type SurfaceKind =
  | 'concrete'
  | 'seatPlastic'
  | 'steel'
  | 'glass'
  | 'membrane'
  | 'grass'
  | 'asphalt'
  | 'paving'
  | 'carPaint'
  | 'tyre'

export type DetailKind = 'concrete' | 'asphalt' | 'membrane'

export interface SurfaceLook {
  /** 0 = mirror-like, 1 = fully matte. */
  roughness: number
  /** 1 for metals, 0 for everything else. */
  metalness: number
  /** A clear varnish over the paint (car paint), 0 = none. */
  clearcoat: number
  /** The small texture of the surface, or null (smooth). */
  detail: DetailKind | null
  /** How much the texture darkens and lightens the color (0 to 1; a look). */
  detailStrength: number
  /** Measured reflectance (albedo, 0 to 1, linear) when the surface has its own color, or null (it takes the club colors). */
  albedo: number | null
  /** How much of the surroundings it reflects (1 = all; ground surfaces less, or seen low they turn gray: a look). */
  reflection: number
}

export const SURFACES: Record<SurfaceKind, SurfaceLook> = {
  // Concrete: albedo 0.51 (Physically Based); matte (a look).
  concrete: { roughness: 0.9, metalness: 0, clearcoat: 0, detail: 'concrete', detailStrength: 0.25, albedo: 0.51, reflection: 1 },
  // Seats: glossy plastic 0.1 to matte 0.4 (Roblox): a stadium seat is in between, weathered (a look within that range).
  seatPlastic: { roughness: 0.35, metalness: 0, clearcoat: 0, detail: null, detailStrength: 0, albedo: null, reflection: 1 },
  // Steel (roof trusses, frames, posts): metal; stainless albedo about 0.64 (Physically Based); brushed (a look).
  steel: { roughness: 0.45, metalness: 1, clearcoat: 0, detail: null, detailStrength: 0, albedo: 0.64, reflection: 1 },
  // Glass: roughness 0 is clear window glass (Autodesk).
  glass: { roughness: 0.05, metalness: 0, clearcoat: 0, detail: null, detailStrength: 0, albedo: null, reflection: 1 },
  // A PTFE membrane: woven fibre under a coating (§5): soft sheen (a look).
  membrane: { roughness: 0.6, metalness: 0, clearcoat: 0, detail: 'membrane', detailStrength: 0.12, albedo: null, reflection: 1 },
  // Grass: albedo about 0.1 (Physically Based); matte (a look). The field keeps its own mowing texture.
  grass: { roughness: 0.95, metalness: 0, clearcoat: 0, detail: null, detailStrength: 0, albedo: 0.1, reflection: 0.25 },
  // Fresh asphalt: albedo 0.04 (Physically Based); matte with a grain (a look).
  asphalt: { roughness: 0.92, metalness: 0, clearcoat: 0, detail: 'asphalt', detailStrength: 0.45, albedo: 0.043, reflection: 0.25 },
  // Paving stones of the plaza: like concrete (a look).
  paving: { roughness: 0.85, metalness: 0, clearcoat: 0, detail: 'concrete', detailStrength: 0.25, albedo: null, reflection: 0.25 },
  // Car paint: a nonmetal under a clear coat (PlayCanvas); the coat is glossy (a look).
  carPaint: { roughness: 0.4, metalness: 0, clearcoat: 1, detail: null, detailStrength: 0, albedo: null, reflection: 1 },
  // Tyre rubber: albedo 0.023 (Physically Based); matte (a look).
  tyre: { roughness: 0.9, metalness: 0, clearcoat: 0, detail: null, detailStrength: 0, albedo: 0.023, reflection: 1 },
}

/** How many meters one copy of each detail texture covers (a look: pores and grains at a believable size). */
export const DETAIL_TILE_METERS: Record<DetailKind, number> = { concrete: 6, asphalt: 1.5, membrane: 1 }

export type EnvironmentTime = 'day' | 'sunset' | 'night'

export interface EnvironmentLook {
  /** Colors of the sky straight up, at the horizon and of the ground (what the surfaces reflect). */
  zenith: string
  horizon: string
  ground: string
  /** How strongly the surroundings light and reflect on the realistic materials (a look). */
  intensity: number
}

/**
 * The surroundings reflected by the realistic materials in photo mode (step 2), made by code (no
 * picture downloaded): a sky gradient over a ground, following day, sunset and night. Colors close to
 * the scene sky (core/dayNight.ts); all a look.
 */
export const ENVIRONMENT_LOOK: Record<EnvironmentTime, EnvironmentLook> = {
  day: { zenith: '#4f7fc4', horizon: '#c9dcec', ground: '#5d5b52', intensity: 0.45 },
  sunset: { zenith: '#34497e', horizon: '#ff9a4a', ground: '#4a362c', intensity: 0.4 },
  night: { zenith: '#04060c', horizon: '#141b2a', ground: '#0a0a0c', intensity: 0.5 },
}

/** Which surroundings: sunset wins (it only exists in photo mode), then night. */
export function environmentTime(night: boolean, sunset: boolean): EnvironmentTime {
  return sunset ? 'sunset' : night ? 'night' : 'day'
}

/** Pixels per side of a detail texture (a look: fine enough up close, small in memory). */
export const DETAIL_SIZE = 256

/** A tileable value noise: a periodic lattice of random values, smoothly blended (cells per side). */
function valueNoise(size: number, cells: number, random: () => number): Float32Array {
  const lattice = Float32Array.from({ length: cells * cells }, () => random())
  const out = new Float32Array(size * size)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells
    const y0 = Math.floor(fy)
    const ty = smooth(fy - y0)
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells
      const x0 = Math.floor(fx)
      const tx = smooth(fx - x0)
      // The lattice wraps around, so the texture tiles without a seam.
      const at = (i: number, j: number) => lattice[((j % cells) * cells + (i % cells)) | 0]
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx
      out[y * size + x] = top + (bottom - top) * ty
    }
  }
  return out
}

/** Several octaves of noise added together, from coarse to fine, scaled to 0..1. */
function fractalNoise(size: number, firstCells: number, octaves: number, random: () => number): Float32Array {
  const out = new Float32Array(size * size)
  let [cells, weight, total] = [firstCells, 1, 0]
  for (let o = 0; o < octaves && cells <= size; o++) {
    const layer = valueNoise(size, cells, random)
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * weight
    total += weight
    cells *= 2
    weight *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

/**
 * The detail texture of a surface, one value per pixel from 0 to 255 (128 = no change), tileable:
 * - concrete: soft blotches and pores (small dark pits);
 * - asphalt: a fine grain with light stones of the aggregate;
 * - membrane: a fine weave of threads, both ways.
 * The same kind and seed always give the same pixels.
 */
export function detailTexture(kind: DetailKind, size = DETAIL_SIZE, seed = 1): Uint8Array {
  const random = randomSequence(seed * 7919 + kind.length * 104729)
  const value = new Float32Array(size * size)
  if (kind === 'concrete') {
    const blotches = fractalNoise(size, 4, 6, random)
    value.set(blotches)
    // Pores: a few pixels clearly darker (a look: about 1 in 150).
    for (let i = 0; i < value.length; i++) if (random() < 1 / 150) value[i] *= 0.45
  } else if (kind === 'asphalt') {
    const grain = fractalNoise(size, 32, 3, random)
    for (let i = 0; i < value.length; i++) {
      value[i] = 0.3 + grain[i] * 0.4
      // Stones of the aggregate, lighter (a look: about 1 in 40).
      if (random() < 1 / 40) value[i] = 0.85 + random() * 0.15
    }
  } else {
    // A weave: threads every 4 pixels both ways, over and under in turn, on a faint blotchy base.
    const base = fractalNoise(size, 8, 3, random)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const across = Math.abs(((x % 4) - 1.5) / 1.5)
        const along = Math.abs(((y % 4) - 1.5) / 1.5)
        const over = ((x >> 2) + (y >> 2)) % 2 === 0 ? 1 - across : 1 - along
        value[y * size + x] = 0.35 + 0.4 * over + 0.25 * base[y * size + x]
      }
    }
  }
  // Centered on 128: the mean of the texture is "no change", so the color of the surface stays right.
  let mean = 0
  for (const v of value) mean += v
  mean /= value.length
  const out = new Uint8Array(size * size)
  for (let i = 0; i < value.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(128 + (value[i] - mean) * 255)))
  return out
}

/**
 * The texture as a color map (r g b a), which three multiplies with the surface color: a gray of
 * 1 - strength/2 on average, ±strength/2 with the texture, so the spots can be lighter than the mean.
 */
export function detailColorPixels(detail: Uint8Array, strength: number): Uint8Array {
  const out = new Uint8Array(detail.length * 4)
  for (let i = 0; i < detail.length; i++) {
    const v = 1 - strength / 2 + ((detail[i] - 128) / 255) * strength
    const g = Math.max(0, Math.min(255, Math.round(v * 255)))
    out.set([g, g, g, 255], i * 4)
  }
  return out
}

/**
 * The texture as a roughness map: the roughness itself in every pixel, the surface roughness ±0.15 (a
 * look). three multiplies the map (green channel) by the material roughness, so that is set to 1.
 */
export function detailRoughnessPixels(detail: Uint8Array, roughness: number): Uint8Array {
  const out = new Uint8Array(detail.length * 4)
  for (let i = 0; i < detail.length; i++) {
    const r = Math.max(0, Math.min(1, roughness + ((detail[i] - 128) / 255) * 0.3))
    const g = Math.round(r * 255)
    out.set([g, g, g, 255], i * 4)
  }
  return out
}
