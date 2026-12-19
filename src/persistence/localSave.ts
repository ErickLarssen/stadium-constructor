// Saving the stadium in the browser (localStorage), so it is still there next time.
// The storage is passed in as a parameter: the app uses the browser's, the tests a fake one.
// If the browser blocks the storage (e.g. some private modes), nothing breaks: we just don't save.

import type { StadiumSpec } from '../core/spec'
import { SAVE_KEY, type StorageLike } from './saveKeys'
import { type SpecResult, specFromJson, specToJson } from './specJson'

// The keys and the storage live in saveKeys.ts (phase 44: the home uses them without the stadium format).
export { BACKUP_KEY, getBrowserStorage, SAVE_KEY, type StorageLike } from './saveKeys'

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
