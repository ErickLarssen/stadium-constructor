// Limits of every tier control in the editor panel, and how new tiers are created.
// Pure: no React. Keeping the limits here (and testing them against the zod schema)
// guarantees the panel can never produce an invalid stadium.

import { createDefaultSpec, createTierSections, type Tier } from './spec'
import { DEFAULT_C_VALUE, MAX_OVERHANG, maxOverhang, OVERHANG_MIN_GAP, type RakeTier, rowRise } from './tierLayout'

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
  /** Progressive rake: height of the LAST step. The real minimum is the first step (see topRiserRange). */
  topRiserHeight: { min: 0.25, max: 0.8, step: 0.01 },
  /** Depth of each step ("Mais opções"). */
  rowDepth: { min: 0.7, max: 1.0, step: 0.05 },
  /** An aisle every N seats ("Mais opções"). */
  aisleEvery: { min: 8, max: 40, step: 1 },
  /** Lower tier: distance from the field line. The real minimum is the runoff strip (see lowerSetbackRange). */
  lowerSetback: { min: 0, max: 30, step: 0.5 },
  /** Lower tier: height of the first row above the grass. */
  lowerBaseHeight: { min: 0, max: 5, step: 0.1 },
  /** Upper tiers: gap behind the last row of the tier below; negative = overhang (real minimum: upperSetbackRange). */
  upperSetback: { min: -MAX_OVERHANG, max: 10, step: 0.5 },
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

/** Top step of a progressive rake: never lower than the first step (otherwise it would get flatter at the top). */
export function topRiserRange(riserHeight: number): Range {
  return { ...TIER_LIMITS.topRiserHeight, min: Math.min(riserHeight, TIER_LIMITS.topRiserHeight.max) }
}

/**
 * Changes for a new first-step height. The top step is pushed up with it when needed,
 * so the top is never flatter than the bottom. Always returns both fields, so a slider
 * drag is one undo step (same change key every time).
 */
export function riserHeightChanges(tier: Pick<Tier, 'topRiserHeight'>, riserHeight: number) {
  return { riserHeight, topRiserHeight: Math.max(tier.topRiserHeight, riserHeight) }
}

/** How much taller the top step starts when switching to a progressive rake. */
const PROGRESSIVE_START_EXTRA = 0.12

/**
 * Changes for switching the rake. Going progressive makes the top step visibly taller
 * (+12 cm) if it was not already, so the change shows right away. Going to the C value rake sets cValue.
 */
export function rakeChanges(tier: Pick<Tier, 'riserHeight' | 'topRiserHeight' | 'cValue'>, rake: Tier['rake']) {
  if (rake === 'constant') return { rake }
  // C value (phase 24): keep the one chosen before, or start at the preferred 90 mm.
  if (rake === 'cvalue') return { rake, cValue: tier.cValue ?? DEFAULT_C_VALUE }
  const wanted = Math.max(tier.topRiserHeight, tier.riserHeight + PROGRESSIVE_START_EXTRA)
  return { rake, topRiserHeight: Math.min(TIER_LIMITS.topRiserHeight.max, Math.round(wanted * 100) / 100) }
}

/** Upper tier setback: can go negative (overhang) as far as the tier below allows. */
export function upperSetbackRange(below: Pick<Tier, 'rows' | 'rowDepth'>): Range {
  const limit = maxOverhang(below)
  // Round down to the slider step, so the minimum is a value the slider can reach.
  const step = TIER_LIMITS.upperSetback.step
  return { ...TIER_LIMITS.upperSetback, min: -Math.floor(limit / step) * step }
}

/** Upper tier gap: at least OVERHANG_MIN_GAP (4 m) when it overhangs (people below need 3 m of headroom). */
export function upperBaseHeightRange(setback: number, hasBoxes = false): Range {
  return setback < 0 || hasBoxes ? { ...TIER_LIMITS.upperBaseHeight, min: OVERHANG_MIN_GAP } : TIER_LIMITS.upperBaseHeight
}

/**
 * Changes for a new upper setback. Going into overhang lifts the gap to OVERHANG_MIN_GAP if it was lower.
 * Always returns both fields, so a slider drag is one undo step.
 */
export function upperSetbackChanges(tier: Pick<Tier, 'baseHeight'>, setback: number) {
  return { setback, baseHeight: setback < 0 ? Math.max(tier.baseHeight, OVERHANG_MIN_GAP) : tier.baseHeight }
}

/**
 * The C values offered in the panel (phase 24). REFERENCIAS.md §1 "Valor C": mín. 60 mm,
 * preferível 90 mm, ótimo 120 mm [Norma] (FIFA 2.3).
 */
export const C_VALUE_OPTIONS = [60, 90, 120] as const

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

/**
 * Lowest and tallest step of a tier, with their angles: what the panel shows for the C value rake
 * (phase 24), where the steps are computed and there is no slider. The tier must be resolved.
 */
export function stepRange(tier: RakeTier): { low: number; high: number; lowAngle: number; highAngle: number } {
  const risers: number[] = []
  for (let row = 1; row < tier.rows; row++) risers.push(rowRise(tier, row) - rowRise(tier, row - 1))
  const low = risers.length ? Math.min(...risers) : tier.riserHeight
  const high = risers.length ? Math.max(...risers) : tier.riserHeight
  return { low, high, lowAngle: stepAngleDegrees(low, tier.rowDepth), highAngle: stepAngleDegrees(high, tier.rowDepth) }
}
