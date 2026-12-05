// Limits of every tier control in the editor panel, and how new tiers are created.
// Pure: no React. Keeping the limits here (and testing them against the zod schema)
// guarantees the panel can never produce an invalid stadium.

import { createDefaultSpec, createTierSections, type Tier } from './spec'

export interface Range {
  min: number
  max: number
  step: number
}

/** Maximum number of tiers (rings). */
export const MAX_TIERS = 3

export const TIER_LIMITS = {
  rows: { min: 5, max: 60, step: 1 },
  /** Height of each step: sets the steepness of the stand. */
  riserHeight: { min: 0.25, max: 0.7, step: 0.01 },
  /** Depth of each step ("Mais opções"). */
  rowDepth: { min: 0.7, max: 1.0, step: 0.05 },
  /** An aisle every N seats ("Mais opções"). */
  aisleEvery: { min: 8, max: 40, step: 1 },
  /** Lower tier: distance from the field line. The real minimum is the runoff strip (see lowerSetbackRange). */
  lowerSetback: { min: 0, max: 30, step: 0.5 },
  /** Lower tier: height of the first row above the grass. */
  lowerBaseHeight: { min: 0, max: 5, step: 0.1 },
  /** Upper tiers: gap behind the last row of the tier below. */
  upperSetback: { min: 0, max: 10, step: 0.5 },
  /** Upper tiers: vertical gap above the last step of the tier below. */
  upperBaseHeight: { min: 0.5, max: 8, step: 0.1 },
} satisfies Record<string, Range>

/** The lower tier cannot start on the runoff strip: its minimum distance is the runoff. */
export function lowerSetbackRange(runoff: number): Range {
  return { ...TIER_LIMITS.lowerSetback, min: Math.min(runoff, TIER_LIMITS.lowerSetback.max) }
}

/** Approximate steepness of a stand, in degrees (e.g. 0.4 m up per 0.8 m deep ≈ 27°). */
export function stepAngleDegrees(riserHeight: number, rowDepth: number): number {
  return (Math.atan2(riserHeight, rowDepth) * 180) / Math.PI
}

/** First free id of the form "tier-N". */
export function nextTierId(tiers: readonly Pick<Tier, 'id'>[]): string {
  const used = new Set(tiers.map((t) => t.id))
  let n = 0
  while (used.has(`tier-${n}`)) n++
  return `tier-${n}`
}

/** A new lower tier, same as the default stadium's (4 sides on, corners off). */
export function createLowerTier(id: string): Tier {
  return {
    ...createDefaultSpec().tiers[0],
    id,
    level: 0,
    sections: createTierSections(id, true, false),
  }
}

/**
 * A new tier on top of `below`: right behind it (setback 0), 2.5 m above it,
 * with the same sides and corners turned on.
 */
export function createUpperTier(below: Tier, id: string): Tier {
  const level = (below.level + 1) as Tier['level']
  const sections = createTierSections(id, false, false).map((section) => {
    const match = below.sections.find((s) => JSON.stringify(s.placement) === JSON.stringify(section.placement))
    return { ...section, enabled: match?.enabled ?? false }
  })
  return {
    id,
    level,
    rows: 15,
    rowDepth: 0.85,
    riserHeight: 0.5,
    rake: below.rake,
    topRiserHeight: below.rake === 'progressive' ? Math.max(0.5, below.topRiserHeight) : 0.5,
    baseHeight: 2.5,
    setback: 0,
    aisleEvery: 20,
    sections,
  }
}
