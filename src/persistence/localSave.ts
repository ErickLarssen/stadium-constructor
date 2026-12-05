// Saving the stadium in the browser (localStorage), so it is still there next time.
// The storage is passed in as a parameter: the app uses the browser's, the tests a fake one.
// If the browser blocks the storage (e.g. some private modes), nothing breaks: we just don't save.

import type { StadiumSpec } from '../core/spec'
import { type SpecResult, specFromJson, specToJson } from './specJson'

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

/** The saved stadium: null when nothing is saved, otherwise the validated stadium or the problem. */
export function readSaved(storage: StorageLike | null, key = SAVE_KEY): SpecResult | null {
  if (!storage) return null
  let json: string | null
  try {
    json = storage.getItem(key)
  } catch {
    return null
  }
  return json === null ? null : specFromJson(json)
}

/** Saves a stadium. Returns false if the browser refused (storage full or blocked). */
export function writeSaved(storage: StorageLike | null, spec: StadiumSpec, key = SAVE_KEY): boolean {
  if (!storage) return false
  try {
    storage.setItem(key, specToJson(spec))
    return true
  } catch {
    return false
  }
}

export function removeSaved(storage: StorageLike | null, key: string): void {
  try {
    storage?.removeItem(key)
  } catch {
    // Nothing to do: the storage is blocked.
  }
}
