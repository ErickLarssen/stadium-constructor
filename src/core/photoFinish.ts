// "Acabamento realista" (phase 38, step 3): in photo mode, the realistic materials (step 2) plus two
// screen effects from three.js itself (examples/jsm/postprocessing, no new dependency):
// - ambient occlusion (GTAO): soft dark in corners, under the rows and where pieces meet;
// - bloom: a glow around what is very bright (floodlights, screens, lit windows; the sun at sunset).
// Pure functions: no React, no three.js.
//
// Cost (REFERENCIAS.md §7, "Materiais (PBR)"): GTAO is the better and the more expensive ambient
// occlusion, and it draws the whole scene once more (normals and depth); bloom also weighs on an
// integrated GPU. So the occlusion is drawn only with the camera still: worked out once when the
// camera stops, then reused (a light blend over each frame) and worked out again once a second, in
// case something in the scene changed; always fresh in the saved photo. Bloom is off by day (it barely
// shows). The whole finish starts off at the low graphics quality.
import type { TimeOfDay } from './dayNight'
import type { Quality } from './quality'

/** The finish starts on, except at the low graphics quality (like the shadows). */
export function defaultFinish(quality: Quality): boolean {
  return quality !== 'low'
}

/**
 * Ambient occlusion in meters of the scene (a look): how far a surface looks for neighbors that
 * hide the sky from it (about a row of seats) and how strong the dark is.
 */
export const OCCLUSION = { radius: 2.5, thickness: 2, distanceExponent: 1.5, samples: 16, intensity: 1 }

/** The pixels of the occlusion: half the screen at medium quality, the whole at high (a look). */
export function occlusionScale(quality: Quality): number {
  return quality === 'high' ? 1 : 0.5
}

/**
 * Bloom (a look): only what is brighter than `threshold` (linear light, before the tone mapping)
 * glows. Faint by day (the bright sky would glow all over), stronger at sunset and at night, when the
 * lights are what matters.
 */
export function bloomLook(time: TimeOfDay): { strength: number; radius: number; threshold: number } {
  if (time === 'night') return { strength: 0.7, radius: 0.5, threshold: 0.85 }
  if (time === 'sunset') return { strength: 0.45, radius: 0.5, threshold: 0.95 }
  // By day: off (strength 0), the sky is already the brightest thing.
  return { strength: 0, radius: 0.4, threshold: 1.2 }
}

/** Frames with the camera still before the occlusion comes in (a look: a quarter of a second). */
export const STILL_FRAMES = 15

/** With the camera still, the occlusion is worked out again every this many frames (a look: about a second). */
export const REFRESH_FRAMES = 60

/**
 * What the occlusion does in this frame: 'off' while the camera moves (and just after), 'compute' when
 * it is worked out (the camera has just stopped, once a second after that, and in the saved photo),
 * 'reuse' in between (the last result blended again, cheap).
 */
export function occlusionStep(stillFrames: number, saving: boolean): 'off' | 'compute' | 'reuse' {
  if (saving) return 'compute'
  if (stillFrames < STILL_FRAMES) return 'off'
  return (stillFrames - STILL_FRAMES) % REFRESH_FRAMES === 0 ? 'compute' : 'reuse'
}
