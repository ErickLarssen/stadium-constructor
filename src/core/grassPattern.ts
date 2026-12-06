// The mowing pattern of the grass (phase 13): which parts of the pitch look lighter.
// Pure functions: no React, no three.js (the scene turns the result into a texture).
//
// Real pitches get their pattern from the mower: the grass bent one way looks lighter.
//   plain    = one color (as before)
//   stripes  = bands across the pitch, from touchline to touchline
//   checker  = the same bands, crossed by bands along the pitch (squares)
//   circles  = rings around the center spot
//
// Coordinates: the center of the field at (0, 0), length along X, width along Z (meters).

import type { GrassPattern, StadiumSpec } from './spec'

/** About how wide one mowed band (or ring) is, in meters (real pitches: 5 to 6 m). */
export const GRASS_BAND = 5.5

/**
 * Number of bands along a length: ODD, so there is a band in the middle and the pattern is
 * the same at both ends (mirrored on the halfway line), like on a real pitch.
 */
export function bandsAlong(length: number): number {
  return Math.max(1, 2 * Math.round((length / GRASS_BAND - 1) / 2) + 1)
}

/** Whether the grass at (x, z) is the lighter shade. */
export function isLightGrass(pattern: GrassPattern, x: number, z: number, field: Pick<StadiumSpec['field'], 'length' | 'width'>): boolean {
  if (pattern === 'plain') return false
  if (pattern === 'circles') {
    return Math.floor(Math.hypot(x, z) / GRASS_BAND) % 2 === 1
  }
  const along = bandsAlong(field.length)
  const i = Math.min(along - 1, Math.floor(((x + field.length / 2) / field.length) * along))
  if (pattern === 'stripes') return i % 2 === 1
  const across = bandsAlong(field.width)
  const j = Math.min(across - 1, Math.floor(((z + field.width / 2) / field.width) * across))
  return (i + j) % 2 === 1
}

/**
 * The pattern as an image of `width` x `height` pixels covering the pitch: 1 = lighter shade.
 * Row 0 is the side at z = -width/2, column 0 the end at x = -length/2 (pixel centers).
 */
export function grassPatternImage(
  pattern: GrassPattern,
  field: Pick<StadiumSpec['field'], 'length' | 'width'>,
  width: number,
  height: number,
): Uint8Array {
  const image = new Uint8Array(width * height)
  if (pattern === 'plain') return image
  for (let row = 0; row < height; row++) {
    const z = ((row + 0.5) / height - 0.5) * field.width
    for (let column = 0; column < width; column++) {
      const x = ((column + 0.5) / width - 0.5) * field.length
      image[row * width + column] = isLightGrass(pattern, x, z, field) ? 1 : 0
    }
  }
  return image
}
