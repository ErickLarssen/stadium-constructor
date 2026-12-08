// "Lados independentes" (phase 26): a straight side can have its own rows, rake and setback.
// Pure functions: no React, no three.js.
//
// A side's `override` only lists what is different; everything else comes from its tier.
// resolveTiers (tierLayout.ts) resolves the tiers again for each side that has an active override
// and keeps the result in `tier.at[side]`; tierAt() gives the tier as it is at a placement.
//
// Temporary rules of step 1 (lifted in steps 2 and 3 of phase 26):
//   1. an override only counts on the TOP tier of its side (nothing rests on it);
//   2. the corners next to a side with an override are not built (no transition yet).

// Only TYPES from spec.ts: spec.ts uses benches.ts, which uses tierLayout.ts, which uses this file.
import type { PlacementKey, SectionPlacement, SectionOverride, Tier } from './spec'

/** Key of a placement (same as spec.ts placementKey, kept here to avoid an import cycle). */
export function sideKey(placement: SectionPlacement): PlacementKey {
  return placement.kind === 'side' ? placement.side : placement.corner
}

/** The sides that can have an override (corners never do). */
export const OVERRIDE_SIDES: readonly PlacementKey[] = ['north', 'south', 'east', 'west']

/** The corners next to each side. */
export const SIDE_CORNERS: Record<'north' | 'south' | 'east' | 'west', readonly PlacementKey[]> = {
  north: ['ne', 'nw'],
  south: ['se', 'sw'],
  east: ['ne', 'se'],
  west: ['nw', 'sw'],
}

/** The fields of a tier a side can change. */
export const OVERRIDE_FIELDS = ['rows', 'rake', 'riserHeight', 'topRiserHeight', 'cValue', 'setback'] as const

function sectionAt(tier: Pick<Tier, 'sections'>, key: PlacementKey) {
  return tier.sections.find((section) => sideKey(section.placement) === key)
}

/**
 * Whether a tier is the top one at a side: no tier above it has that side turned on.
 * Rule 1 of step 1: only there an override counts.
 */
export function isTopAtSide(tiers: readonly Pick<Tier, 'level' | 'sections'>[], tier: Pick<Tier, 'level'>, key: PlacementKey): boolean {
  return !tiers.some((other) => other.level > tier.level && sectionAt(other, key)?.enabled === true)
}

/** The override that counts for a tier at a side, or undefined (none, side off, or not the top tier there). */
export function activeOverride(
  tiers: readonly Pick<Tier, 'level' | 'sections'>[],
  tier: Pick<Tier, 'level' | 'sections'> & Partial<Pick<Tier, (typeof OVERRIDE_FIELDS)[number]>>,
  key: PlacementKey,
): SectionOverride | undefined {
  if (!OVERRIDE_SIDES.includes(key)) return undefined
  const section = sectionAt(tier, key)
  if (!section?.enabled || !section.override || !hasChanges(section.override, tier)) return undefined
  return isTopAtSide(tiers, tier, key) ? section.override : undefined
}

/**
 * Whether an override changes anything. With the tier, a value equal to the tier's does not count
 * (a side just marked as different, with the tier's own values, changes nothing yet).
 */
export function hasChanges(override: SectionOverride, tier?: Partial<Pick<Tier, (typeof OVERRIDE_FIELDS)[number]>>): boolean {
  return OVERRIDE_FIELDS.some((field) => override[field] !== undefined && (!tier || override[field] !== tier[field]))
}

/** The values a side starts with when it is marked as different: the tier's own. */
export function overrideFromTier(tier: Pick<Tier, (typeof OVERRIDE_FIELDS)[number]>): SectionOverride {
  return {
    rows: tier.rows,
    rake: tier.rake,
    riserHeight: tier.riserHeight,
    topRiserHeight: tier.topRiserHeight,
    ...(tier.cValue !== undefined ? { cValue: tier.cValue } : {}),
    setback: tier.setback,
  }
}

/** The tier with a side's changes (same object when there are none). */
export function applyOverride<T extends Tier>(tier: T, override: SectionOverride | undefined): T {
  if (!override || !hasChanges(override)) return tier
  const changes: Partial<Tier> = {}
  for (const field of OVERRIDE_FIELDS) {
    const value = override[field]
    if (value !== undefined) Object.assign(changes, { [field]: value })
  }
  return { ...tier, ...changes }
}

/** The sides where some tier has an active override. */
export function sidesWithOverrides(tiers: readonly Tier[]): PlacementKey[] {
  return OVERRIDE_SIDES.filter((key) => tiers.some((tier) => activeOverride(tiers, tier, key) !== undefined))
}

/**
 * Rule 2 of step 1: a corner of a tier is not built while one of its two sides, in the same tier,
 * has an active override.
 */
export function isCornerBlockedByOverride(
  tiers: readonly Pick<Tier, 'level' | 'sections'>[],
  tier: Pick<Tier, 'level' | 'sections'> & Partial<Pick<Tier, (typeof OVERRIDE_FIELDS)[number]>>,
  placement: SectionPlacement,
): boolean {
  if (placement.kind !== 'corner') return false
  const corner = placement.corner
  return OVERRIDE_SIDES.some(
    (side) => SIDE_CORNERS[side as keyof typeof SIDE_CORNERS].includes(corner) && activeOverride(tiers, tier, side) !== undefined,
  )
}
