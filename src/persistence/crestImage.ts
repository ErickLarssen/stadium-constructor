// The user's own crest image (phase 19, step 6). It stays ONLY in this browser (localStorage),
// apart from the stadium: it never goes into the StadiumSpec nor into the share link (a picture
// would make the link huge, and it may belong to someone else). The storage is a parameter, like
// in localSave.ts.

import type { StorageLike } from './localSave'

export const CREST_IMAGE_KEY = 'stadium-builder:crest-image'
/** The image is shrunk to fit this many pixels on its longest side. */
export const CREST_IMAGE_MAX = 512
/** Files bigger than this are refused before reading them (bytes). */
export const CREST_IMAGE_MAX_FILE = 10 * 1024 * 1024

/** Only pictures saved by this app: PNG data URLs. */
export function isCrestImageData(text: string): boolean {
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(text)
}

/** The size of the image after shrinking it to fit CREST_IMAGE_MAX (never enlarged). Whole pixels, at least 1. */
export function fitInside(width: number, height: number, max = CREST_IMAGE_MAX): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** The saved image (a PNG data URL), or null. Anything else in that key is ignored. */
export function readCrestImage(storage: StorageLike | null): string | null {
  try {
    const text = storage?.getItem(CREST_IMAGE_KEY) ?? null
    return text !== null && isCrestImageData(text) ? text : null
  } catch {
    return null
  }
}

/** Saves the image. False if the browser refused (storage full or blocked). */
export function writeCrestImage(storage: StorageLike | null, data: string): boolean {
  if (!storage || !isCrestImageData(data)) return false
  try {
    storage.setItem(CREST_IMAGE_KEY, data)
    return true
  } catch {
    return false
  }
}

export function removeCrestImage(storage: StorageLike | null): void {
  try {
    storage?.removeItem(CREST_IMAGE_KEY)
  } catch {
    // Nothing to do: the storage is blocked.
  }
}
