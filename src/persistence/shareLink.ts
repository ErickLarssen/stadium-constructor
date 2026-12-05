// The share link: the whole stadium, compressed, at the end of the address.
//   https://site/#s=<compressed stadium>
// The part after "#" never goes to a server: the stadium stays in the link itself.
//
// Note: the compressed text can contain "+". Generic URL readers (URLSearchParams)
// turn "+" into a space, so the "#s=" part is read by hand here.

import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { StadiumSpec } from '../core/spec'
import { type SpecResult, specFromJson, specToJson } from './specJson'

/** Name of the link field that carries the stadium: "#s=...". */
export const LINK_FIELD = 's'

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

/** The stadium data in a hash like "#s=abc", or null if the hash has none. */
export function linkDataFromHash(hash: string): string | null {
  const fields = hash.replace(/^#/, '').split('&')
  const field = fields.find((part) => part.startsWith(`${LINK_FIELD}=`))
  return field === undefined ? null : field.slice(LINK_FIELD.length + 1)
}

/** The full share link: the page address (without any old hash) + "#s=<stadium>". */
export function buildShareUrl(spec: StadiumSpec, pageUrl: string): string {
  const base = pageUrl.split('#')[0]
  return `${base}#${LINK_FIELD}=${specToLinkData(spec)}`
}
