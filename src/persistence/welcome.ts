// Remembers whether this browser has already seen the welcome screen.
// Kept apart from the stadium: it is not part of the save, the link or the undo history.

import type { StorageLike } from './localSave'

export const WELCOME_KEY = 'stadium-builder:welcome-seen'

/** True if the welcome screen was already closed in this browser. */
export function hasSeenWelcome(storage: StorageLike | null): boolean {
  try {
    return storage?.getItem(WELCOME_KEY) === '1'
  } catch {
    return false
  }
}

/** Remembers that the welcome screen was closed. */
export function markWelcomeSeen(storage: StorageLike | null): void {
  try {
    storage?.setItem(WELCOME_KEY, '1')
  } catch {
    // Storage blocked: the screen will just show again next time.
  }
}
