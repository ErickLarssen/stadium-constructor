// The texture of the ground around the stadium (phase 20): one tile of core/surroundings.ts
// (groundShade), repeating; the material color tints it. Used by the ground (Field.tsx) and the
// plaza (SurroundingElements.tsx).

import { Color, DataTexture, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { groundShade, type GroundKind } from '../core/surroundings'

/** Pixels of one ground tile (GROUND_TILE meters). */
const GROUND_TILE_PIXELS = 128
/** The level of a shade of 1 (of 255): room left to be lighter. */
const BASE_LEVEL = 200

/**
 * A white-ish tile, tinted by the material color, repeated `repeat` times across the UVs
 * (0..1 UVs: the size of the surface / GROUND_TILE; UVs in meters: 1 / GROUND_TILE).
 */
export function groundTexture(kind: GroundKind, repeat: number): DataTexture | null {
  if (kind === 'plain') return null
  const shade = groundShade(kind, GROUND_TILE_PIXELS)
  const rgba = new Uint8Array(shade.length * 4)
  shade.forEach((value, i) => {
    const level = Math.max(0, Math.min(255, Math.round(BASE_LEVEL * value)))
    rgba.set([level, level, level, 255], i * 4)
  })
  const texture = new DataTexture(rgba, GROUND_TILE_PIXELS, GROUND_TILE_PIXELS)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(repeat, repeat)
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** The texture is BASE_LEVEL/255 of white where the shade is 1: the color is raised to match. */
export function groundTint(color: string, textured: boolean): Color {
  const tint = new Color(color)
  return textured ? tint.multiplyScalar(255 / BASE_LEVEL) : tint
}
