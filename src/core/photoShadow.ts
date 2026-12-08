// Shadows of the photo mode (phase 22, step 4): the sun (one directional light, the only one with
// a shadow, as CLAUDE.md allows) casts shadows only in photo mode, by day and at sunset. Here: the
// box its shadow covers, fitted to the stadium. Pure functions: no React, no three.js.
//
// The shadow is drawn from a camera at the sun looking at the center of the field. Its square
// covers a sphere around the stadium (stands, roof, masts) plus SHADOW_MARGIN: whatever is inside
// casts and receives shadows; the far landscape does not need them.

import type { StadiumBounds } from './cameraFraming'
import type { Quality } from './quality'

export type Vec3 = [number, number, number]

/** Room around the stadium that still gets shadows (the plaza near the walls, the masts). */
export const SHADOW_MARGIN = 25
/** Size of the shadow picture, in pixels, per graphics quality (low: no shadows by default). */
export const SHADOW_MAP_SIZE: Record<Quality, number> = { low: 1024, medium: 1024, high: 2048 }
/** Shadows only while the sun is up: darkness (0 = day, 1 = night) below this. */
export const SHADOW_MAX_DARKNESS = 0.5

export interface ShadowFrame {
  /** Where the light stands (toward the sun, far enough to see the whole stadium). */
  position: Vec3
  /** Half the side of the square the shadow covers. */
  halfSize: number
  near: number
  far: number
}

/** The shadow box for a stadium of `bounds` with the sun toward `sun`. */
export function shadowFrame(bounds: StadiumBounds, sun: Vec3): ShadowFrame {
  const radius = Math.hypot(bounds.halfLength + SHADOW_MARGIN, bounds.halfWidth + SHADOW_MARGIN, bounds.height + SHADOW_MARGIN)
  const length = Math.hypot(...sun) || 1
  const distance = 2 * radius
  return {
    position: sun.map((v) => (v / length) * distance) as Vec3,
    halfSize: radius,
    near: distance - radius,
    far: distance + radius,
  }
}

/** Whether the sun casts shadows: photo mode with shadows chosen, and the sun up. */
export function sunCastsShadows(photo: boolean, chosen: boolean, darkness: number): boolean {
  return photo && chosen && darkness < SHADOW_MAX_DARKNESS
}

/** Shadows start on, except at the low graphics quality. */
export function defaultShadows(quality: Quality): boolean {
  return quality !== 'low'
}
