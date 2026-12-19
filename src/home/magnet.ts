// Phase 44, step 3: the pull of the magnetic button. Pure, with tests.

export interface MagnetOptions {
  /** How far outside the button (px) the pointer starts pulling it. */
  reach: number
  /** Part of the pointer's distance to the center that the button follows (0..1). */
  strength: number
  /** Longest move of the button (px). */
  max: number
}

/** The default pull: felt from 80 px away, follows 35% of the pointer, at most 14 px (a look). */
export const MAGNET: MagnetOptions = { reach: 80, strength: 0.35, max: 14 }

/**
 * How far the button moves toward the pointer: nothing when the pointer is farther than `reach` from
 * the button's edge; otherwise a part of the distance to the center, never longer than `max`.
 */
export function magnetOffset(
  pointer: { x: number; y: number },
  box: { left: number; top: number; width: number; height: number },
  options: MagnetOptions = MAGNET,
): { x: number; y: number } {
  const cx = box.left + box.width / 2
  const cy = box.top + box.height / 2
  const dx = pointer.x - cx
  const dy = pointer.y - cy
  // Distance from the pointer to the button's edge (0 inside).
  const outX = Math.max(0, Math.abs(dx) - box.width / 2)
  const outY = Math.max(0, Math.abs(dy) - box.height / 2)
  if (Math.hypot(outX, outY) > options.reach) return { x: 0, y: 0 }
  let x = dx * options.strength
  let y = dy * options.strength
  const length = Math.hypot(x, y)
  if (length > options.max) {
    x = (x / length) * options.max
    y = (y / length) * options.max
  }
  return { x, y }
}
