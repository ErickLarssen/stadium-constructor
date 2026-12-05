// Undo/redo history. Pure functions: no React, no zustand.
//
// `past` holds earlier versions (oldest first), `future` holds versions that were undone
// (next one first). Changes made in quick succession with the same `key` (for example,
// dragging one slider) are merged into a single step, so one drag = one undo.

export interface History<T> {
  past: T[]
  future: T[]
  /** Key of the last recorded change, used to merge quick repeated changes. */
  lastKey: string | null
  /** When the last change happened (milliseconds). */
  lastTime: number
}

/** How many steps can be undone. */
export const HISTORY_LIMIT = 50
/** Changes with the same key less than this many milliseconds apart become one step. */
export const MERGE_WINDOW_MS = 500

export function createHistory<T>(): History<T> {
  return { past: [], future: [], lastKey: null, lastTime: 0 }
}

/**
 * Records that the value is about to change.
 * @param previous the value BEFORE the change (what undo will bring back)
 * @param key      what is being changed (e.g. "tier-0:rows"); null = never merge
 * @param now      current time in milliseconds
 */
export function recordChange<T>(
  history: History<T>,
  previous: T,
  key: string | null,
  now: number,
  limit = HISTORY_LIMIT,
): History<T> {
  const sameGesture = key !== null && key === history.lastKey && now - history.lastTime < MERGE_WINDOW_MS
  if (sameGesture) {
    // The state from before the gesture started is already saved: just extend the gesture.
    return { ...history, future: [], lastTime: now }
  }
  return {
    past: [...history.past, previous].slice(-limit),
    future: [],
    lastKey: key,
    lastTime: now,
  }
}

/** Goes back one step. Returns null when there is nothing to undo. */
export function undo<T>(history: History<T>, current: T): { history: History<T>; value: T } | null {
  if (history.past.length === 0) return null
  const value = history.past[history.past.length - 1]
  return {
    value,
    history: { past: history.past.slice(0, -1), future: [current, ...history.future], lastKey: null, lastTime: 0 },
  }
}

/** Goes forward one step (after an undo). Returns null when there is nothing to redo. */
export function redo<T>(
  history: History<T>,
  current: T,
  limit = HISTORY_LIMIT,
): { history: History<T>; value: T } | null {
  if (history.future.length === 0) return null
  const [value, ...future] = history.future
  return {
    value,
    history: { past: [...history.past, current].slice(-limit), future, lastKey: null, lastTime: 0 },
  }
}
