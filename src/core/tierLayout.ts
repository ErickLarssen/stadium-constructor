// Stacked tiers: each upper tier starts where the tier below ends.
// Pure function: no React, no three.js.
//
// In the spec, an upper tier (level 1 or 2) stores its position RELATIVE to the tier below:
//   setback    = horizontal gap behind the last row of the tier below (0 = touching)
//   baseHeight = vertical gap above the last step of the tier below
// resolveTiers() turns that into ABSOLUTE values (distance from the field line,
// height above the grass), which is what capacity and the 3D scene use.

import type { Tier } from './spec'

/** Horizontal distance from the field line to the back edge of the last row. */
export function tierBackEdge(tier: Pick<Tier, 'setback' | 'rows' | 'rowDepth'>): number {
  return tier.setback + tier.rows * tier.rowDepth
}

/** Height of the last (highest) step. */
export function tierTopHeight(tier: Pick<Tier, 'baseHeight' | 'rows' | 'riserHeight'>): number {
  return tier.baseHeight + (tier.rows - 1) * tier.riserHeight
}

/**
 * Returns the tiers sorted by level, with absolute setback and baseHeight.
 * The lowest tier is returned unchanged (same object), so its 3D geometry
 * is not rebuilt when only an upper tier changes.
 */
export function resolveTiers(tiers: readonly Tier[]): Tier[] {
  const sorted = [...tiers].sort((a, b) => a.level - b.level)
  const resolved: Tier[] = []
  for (const tier of sorted) {
    const below = resolved[resolved.length - 1]
    if (!below) {
      resolved.push(tier)
      continue
    }
    resolved.push({
      ...tier,
      setback: tierBackEdge(below) + tier.setback,
      baseHeight: tierTopHeight(below) + tier.baseHeight,
    })
  }
  return resolved
}
