// Where things are saved in the browser, and whether a stadium is saved. Its own small file
// (phase 44): the home asks "is there a stadium to continue?" without loading the stadium format.

/** Where the current stadium is saved. */
export const SAVE_KEY = 'stadium-builder:current'
/** Copy of your stadium made right before opening someone else's link. */
export const BACKUP_KEY = 'stadium-builder:before-link'

/** The part of the browser storage we use. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** The browser storage, or null if it is not available. */
export function getBrowserStorage(): StorageLike | null {
  try {
    // Just reading window.localStorage can throw when it is blocked.
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/**
 * Whether a stadium is saved in this browser (only that something is there: the builder validates it
 * when it opens, and a broken save opens the default with a warning).
 */
export function hasSavedStadium(storage: StorageLike | null): boolean {
  try {
    const text = storage?.getItem(SAVE_KEY)
    return typeof text === 'string' && text.length > 0
  } catch {
    return false
  }
}
