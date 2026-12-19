// Phase 44, step 1: which page the address shows, the home ("/") or the builder ("/construtor").
// Pure (no window), with tests. The browser side is in navigation/navigate.ts.

import { linkDataFromHash } from '../persistence/linkHash'

export type Page = 'home' | 'builder'

/** The address of the builder. */
export const BUILDER_PATH = '/construtor'
/** The address of the home. */
export const HOME_PATH = '/'

/** The path without a trailing "/" (except the root) and in lower case, so "/Construtor/" is the builder too. */
function normalPath(pathname: string): string {
  const lower = pathname.toLowerCase()
  return lower.length > 1 && lower.endsWith('/') ? lower.replace(/\/+$/, '') || '/' : lower
}

/**
 * The page of an address:
 * - a shared stadium ("#s=...") opens the builder on ANY path (old links are "/#s=...");
 * - "/construtor" is the builder;
 * - in development, "?estadio=grande" (the performance test stadium) opens the builder;
 * - anything else is the home (also unknown paths).
 */
export function choosePage(address: { pathname: string; search: string; hash: string }, dev = false): Page {
  if (linkDataFromHash(address.hash) !== null) return 'builder'
  if (normalPath(address.pathname) === BUILDER_PATH) return 'builder'
  if (dev && new URLSearchParams(address.search).get('estadio') === 'grande') return 'builder'
  return 'home'
}

/**
 * The address the builder should show: "/construtor" with the same query and hash, so that after the
 * "#s=" is read and removed, a reload stays in the builder. Null when the address is already right.
 */
export function builderAddress(address: { pathname: string; search: string; hash: string }): string | null {
  if (address.pathname === BUILDER_PATH) return null
  return BUILDER_PATH + address.search + address.hash
}
