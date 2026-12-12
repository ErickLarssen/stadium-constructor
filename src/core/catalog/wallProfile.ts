// The wall of a catalogue facade seen from the side (phase 29): how far it stands out from the
// plain wall at each height. Never inside it, so it can not cut the stands. Pure functions.

import type { WallProfile } from './types'

/** The deepest profile stands out this share of the height of the wall, at most PROFILE_MAX meters (a look). */
export const PROFILE_SHARE = 0.12
export const PROFILE_MAX = 4
/** Waves of the "wavy" profile around the stadium. */
export const PROFILE_WAVES = 12

/** How far a profile stands out at most, on a wall `height` meters tall. */
export function profileDepth(profile: WallProfile | undefined, height: number): number {
  return !profile || profile === 'straight' ? 0 : Math.min(PROFILE_MAX, height * PROFILE_SHARE)
}

/**
 * How far the wall stands out at height share `h` (0 = ground, 1 = the highest top of the stadium)
 * in the direction `angle` from the center of the field, as a share of profileDepth.
 */
export function profileAt(profile: WallProfile, h: number, angle: number): number {
  const t = Math.min(1, Math.max(0, h))
  switch (profile) {
    case 'straight':
      return 0
    case 'flare':
      return t * t
    case 'taper':
      return (1 - t) ** 1.3
    case 'belly':
      return Math.sin(Math.PI * (0.08 + t * 0.92))
    case 'waist':
      return (2 * t - 1) ** 2
    case 'wavy':
      return t * (0.5 + 0.5 * Math.sin(angle * PROFILE_WAVES))
  }
}
