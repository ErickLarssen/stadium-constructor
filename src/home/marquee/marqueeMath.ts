// Phase 44, step 3: the pure parts of the image marquee of the home (rows, sizes, drag).
// Adapted from the "Edge Blur Marquee Hero" reference (docs/referencias-home), rewritten for this project.

/** n mod m, always 0..m (also for negative n). */
export function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

/** The list turned by `by` places (the first `by` items go to the end). */
export function rotate<T>(list: readonly T[], by: number): T[] {
  if (list.length === 0) return []
  const k = mod(by, list.length)
  return list.slice(k).concat(list.slice(0, k))
}

/**
 * Every row shows the same pictures (each picture is in the atlas once), but each row starts at a
 * different one: row r is shifted by this many cards.
 */
export function rowShift(count: number, row: number, rows: number): number {
  return Math.ceil((count * row) / rows)
}

/** Columns and rows of the atlas (one big picture with every card side by side, nearly square). */
export function atlasGrid(count: number): { cols: number; rows: number } {
  const n = Math.max(1, count)
  const cols = Math.ceil(Math.sqrt(n))
  return { cols, rows: Math.ceil(n / cols) }
}

/** Below this width (px) the hero uses the small cards (phones). */
export const SMALL_WIDTH = 810

/** How far from the middle the melt is measured: half the width, at least 300 px (phones keep a clear middle). */
export function edgeSpan(width: number): number {
  return Math.max(width / 2, 300)
}

/**
 * Where a row starts in the simple version (no WebGL): the x (px) of the strip of cards, so that
 * card `pos` sits in the middle. Enough copies are drawn to the left (c0) to fill the screen.
 */
export function flatRowX(width: number, cardWidth: number, step: number, pos: number, count: number): number {
  const n = Math.max(1, count)
  const c0 = Math.ceil(width / (2 * n * step)) + 1
  return width / 2 - cardWidth / 2 - (mod(pos, n) + c0 * n) * step
}

/** Copies of a row needed in the simple version, to cover the whole width. */
export function flatCopies(width: number, step: number, count: number): number {
  const n = Math.max(1, count)
  return (Math.ceil(width / (2 * n * step)) + 1) * 2 + 1
}

/** The row under a point, from its distance to the middle of the hero (px). */
export function rowAt(offsetFromMiddle: number, pitch: number, rows: number): number {
  return clamp(Math.floor(offsetFromMiddle / pitch + rows / 2), 0, rows - 1)
}

/** Fastest throw of a row, in cards per second (a look). */
export const MAX_FLING = 25

/**
 * The speed a row keeps when let go after a drag (cards per second), from the pointer speed (px/ms).
 * Dragging right moves the pictures right, so the row's position goes down.
 */
export function flingSpeed(pointerSpeed: number, step: number): number {
  return clamp((-pointerSpeed * 1000) / Math.max(1, step), -MAX_FLING, MAX_FLING)
}

/** One step of the drift: the row speed eases toward its target (no jump after a throw). */
export function easeSpeed(current: number, target: number, seconds: number, rate = 2.5): number {
  return current + (target - current) * (1 - Math.exp(-seconds * rate))
}
