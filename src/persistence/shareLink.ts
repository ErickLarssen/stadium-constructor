// The share link: the whole stadium, compressed, at the end of the address.
//   https://site/#s=<compressed stadium>
// The part after "#" never goes to a server: the stadium stays in the link itself.
//
// Note: the compressed text can contain "+". Generic URL readers (URLSearchParams)
// turn "+" into a space, so the "#s=" part is read by hand here.

import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { StadiumSpec } from '../core/spec'
import { LINK_FIELD } from './linkHash'
import { type SpecResult, specFromJson, specToJson } from './specJson'

export { LINK_FIELD }

/** Stadium -> compressed text that is safe inside a link. */
export function specToLinkData(spec: StadiumSpec): string {
  return compressToEncodedURIComponent(specToJson(spec))
}

/** Compressed text from a link -> validated stadium (or the reason it failed). */
export function specFromLinkData(data: string): SpecResult {
  const json = data ? decompressFromEncodedURIComponent(data) : null
  if (!json) return { ok: false, problem: 'corrupted' }
  return specFromJson(json)
}

// Reading "#s=" lives in linkHash.ts (phase 44: the home uses it without loading the stadium format).
export { linkDataFromHash } from './linkHash'

/** The full share link: the page address (without any old hash) + "#s=<stadium>". */
export function buildShareUrl(spec: StadiumSpec, pageUrl: string): string {
  const base = pageUrl.split('#')[0]
  return `${base}#${LINK_FIELD}=${specToLinkData(spec)}`
}
