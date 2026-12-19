// Phase 44, step 4: the pure parts of the 3D stadium of the home (pointer, drag, turning).
// Adapted from the "Asteroid Belt Planet" reference (docs/referencias-home), rewritten here.

/** Ease toward a target, the same at any frame rate, never past it. */
export function approach(current: number, target: number, seconds: number, rate: number): number {
  const k = 1 - Math.exp(-Math.max(seconds, 0) * rate)
  return current + (target - current) * k
}

/** The pointer inside a box, as -1..1 on both axes (y up): how far to tilt the camera. */
export function pointerToParallax(x: number, y: number, box: { left: number; top: number; width: number; height: number }): [number, number] {
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  return [clamp(((x - box.left) / Math.max(box.width, 1)) * 2 - 1), clamp(1 - ((y - box.top) / Math.max(box.height, 1)) * 2)]
}

/** The slow sway of the camera when nobody points at it (a look). */
export function idleDrift(seconds: number): [number, number] {
  return [0.35 * Math.sin(seconds * 0.11) + 0.12 * Math.sin(seconds * 0.27 + 1.7), 0.25 * Math.sin(seconds * 0.15 + 0.6)]
}

/** The stadium turns this fast on its own (radians per second: a turn in about 2 minutes, a look). */
export const SPIN = 0.05
/** Fastest turn after a throw (radians per second, a look). */
export const MAX_SPIN = 3
/** How much a pixel of drag turns the stadium (radians, a look). */
export const DRAG_TURN = 0.006

/** The turning speed a drag leaves behind, from the pointer speed (px per ms), never past MAX_SPIN. */
export function throwSpin(pointerSpeed: number): number {
  return Math.max(-MAX_SPIN, Math.min(MAX_SPIN, pointerSpeed * 1000 * DRAG_TURN))
}

/**
 * How far the camera must be to see a stadium of this radius and height whole, with the field of
 * view `fovDeg` (vertical) and the screen shape `aspect` (width / height), plus a margin.
 */
export function cameraDistance(radius: number, height: number, fovDeg: number, aspect: number, margin = 1.02): number {
  const half = (fovDeg * Math.PI) / 360
  const vertical = Math.max(radius * 0.7, height) / Math.tan(half)
  const horizontal = radius / (Math.tan(half) * Math.max(aspect, 0.3))
  return Math.max(vertical, horizontal) * margin
}
