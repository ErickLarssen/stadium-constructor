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

/** The fields that decide how steep a tier is. */
export type RakeTier = Pick<Tier, 'rows' | 'riserHeight' | 'rake' | 'topRiserHeight'>

/**
 * How much higher row number `row` (0 = first row) is than the first row.
 * - constant rake: every step rises riserHeight.
 * - progressive rake: the step between row 0 and row 1 rises riserHeight, and each next
 *   step a bit more, growing evenly up to topRiserHeight for the last step
 *   (steeper at the top, so the people in the back see over the heads in front).
 *
 * Example: 25 rows, 0.40 m at the bottom, 0.55 m at the top -> each step is ~6.5 mm taller
 * than the one below; the last row ends 11.4 m up instead of 9.6 m.
 */
export function rowRise(tier: RakeTier, row: number): number {
  const constant = row * tier.riserHeight
  if (tier.rake !== 'progressive' || tier.rows <= 2) return constant
  const growthPerStep = (tier.topRiserHeight - tier.riserHeight) / (tier.rows - 2)
  // Sum of the growth of steps 1..row: growth · (0 + 1 + … + (row − 1)).
  return constant + (growthPerStep * row * (row - 1)) / 2
}

/** Height of the last (highest) step. */
export function tierTopHeight(tier: Pick<Tier, 'baseHeight'> & RakeTier): number {
  return tier.baseHeight + rowRise(tier, tier.rows - 1)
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
