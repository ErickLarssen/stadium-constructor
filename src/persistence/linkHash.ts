// The "#s=..." part of a share link, read by hand ("+" would turn into a space with URLSearchParams).
// Its own small file (phase 44): the home checks for a shared link without loading the stadium format.

/** Name of the link field that carries the stadium: "#s=...". */
export const LINK_FIELD = 's'

/** The stadium data in a hash like "#s=abc", or null if the hash has none. */
export function linkDataFromHash(hash: string): string | null {
  const fields = hash.replace(/^#/, '').split('&')
  const field = fields.find((part) => part.startsWith(`${LINK_FIELD}=`))
  return field === undefined ? null : field.slice(LINK_FIELD.length + 1)
}
