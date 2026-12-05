// Which stadium to open when the site starts (or when a new link is pasted in the same tab).
// Pure function: it receives what is in the link and in the storage, and decides.
//
// Order (approved 2026-12-06):
//   1. a VALID link   -> open it (your saved stadium is kept as a backup first)
//   2. otherwise      -> your last saved stadium
//   3. otherwise      -> the default stadium
// A broken link shows a warning but never throws away your saved stadium.

import { createDefaultSpec, type StadiumSpec } from '../core/spec'
import { specFromLinkData } from './shareLink'
import type { SpecResult } from './specJson'
import { specToJson } from './specJson'

/** Message to show after starting (the texts live in the UI). */
export type StartupNotice =
  /** Opened someone's link; your previous stadium was kept as a backup. */
  | 'shared-loaded'
  /** The link was broken; opened your saved stadium (or the default). */
  | 'link-invalid'
  /** The saved stadium was damaged; opened the default. */
  | 'save-invalid'

export interface StartupChoice {
  spec: StadiumSpec
  source: 'link' | 'saved' | 'default'
  notice: StartupNotice | null
  /** Stadium to keep as a backup before the link replaces it (null = no backup needed). */
  backup: StadiumSpec | null
}

/**
 * @param linkData the "#s=" data of the address, or null if there is none
 * @param saved    what readSaved() found: null when nothing is saved
 */
export function chooseStartSpec(linkData: string | null, saved: SpecResult | null): StartupChoice {
  const savedSpec = saved?.ok ? saved.spec : null
  const fallback = (notice: StartupNotice | null): StartupChoice =>
    savedSpec
      ? { spec: savedSpec, source: 'saved', notice, backup: null }
      : { spec: createDefaultSpec(), source: 'default', notice: notice ?? (saved ? 'save-invalid' : null), backup: null }

  if (linkData === null) return fallback(null)

  const fromLink = specFromLinkData(linkData)
  if (!fromLink.ok) return fallback('link-invalid')

  // Opening your own link (same stadium you already have): nothing to warn about.
  if (savedSpec && specToJson(savedSpec) === specToJson(fromLink.spec)) {
    return { spec: fromLink.spec, source: 'link', notice: null, backup: null }
  }
  return { spec: fromLink.spec, source: 'link', notice: savedSpec ? 'shared-loaded' : null, backup: savedSpec }
}
