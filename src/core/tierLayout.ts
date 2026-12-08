// Stacked tiers: each upper tier starts where the tier below ends.
// Pure function: no React, no three.js.
//
// In the spec, an upper tier (level 1 or 2) stores its position RELATIVE to the tier below:
//   setback    = horizontal gap behind the last row of the tier below (0 = touching;
//                negative = OVERHANG: the tier reaches forward over the tier below)
//   baseHeight = vertical gap above the last step of the tier below
// resolveTiers() turns that into ABSOLUTE values (distance from the field line,
// height above the grass), which is what capacity and the 3D scene use.

import { activeOverride, applyOverride, sideKey, sidesWithOverrides } from './sectionOverride'
import type { Corner, PlacementKey, SectionPlacement, Side, Tier } from './spec'

/** Horizontal distance from the field line to the back edge of the last row. */
export function tierBackEdge(tier: Pick<Tier, 'setback' | 'rows' | 'rowDepth'>): number {
  return tier.setback + tier.rows * tier.rowDepth
}

/**
 * The fields that decide how steep a tier is. The C value rake also needs where the tier is
 * (setback, baseHeight: ABSOLUTE values, from resolveTiers) and how deep each row is.
 */
export type RakeTier = Pick<Tier, 'rows' | 'riserHeight' | 'rake' | 'topRiserHeight' | 'cValue' | 'setback' | 'baseHeight' | 'rowDepth'>

/** REFERENCIAS.md §1 "Valor C": 90 mm preferred [Norma] (FIFA 2.3). Used when a cvalue tier has no cValue. */
export const DEFAULT_C_VALUE = 90
/** REFERENCIAS.md §1 "Altura do olho de quem está sentado": 1,2 m above the step [Secundária] (Skill-Lync; NRICH). */
export const SEATED_EYE_HEIGHT = 1.2
/**
 * Tallest step the C value rake may make: the same as the tallest step the panel allows
 * (TIER_LIMITS.topRiserHeight.max). Only reached in odd cases, e.g. a first row right on the field line.
 */
export const MAX_STEP_RISER = 0.8

/**
 * Height of each step of a C value rake (phase 24): risers[n] = how much row n+1 is above row n.
 * Green Guide 12.3 (REFERENCIAS.md §1, "Como o valor C funciona"): N = (R + C)(D + T) / D − R, where
 *   D = horizontal distance from the eye to the point of focus (the field line, REFERENCIAS.md §1 [Norma]),
 *   R = height of the eye above it (the grass), T = row depth, C = the C value.
 * The eye is above the middle of the row (where the seats are), SEATED_EYE_HEIGHT above the step.
 * So the person behind sees the field line passing exactly C above the eye in front. Steps grow
 * toward the back (steeper at the top). The tier must be resolved (absolute setback and baseHeight).
 */
export function cValueRisers(tier: RakeTier): number[] {
  const c = (tier.cValue ?? DEFAULT_C_VALUE) / 1000
  const risers: number[] = []
  let rise = 0
  for (let row = 0; row < tier.rows - 1; row++) {
    const d = tier.setback + (row + 0.5) * tier.rowDepth
    const r = tier.baseHeight + rise + SEATED_EYE_HEIGHT
    const n = d > 0 ? ((r + c) * (d + tier.rowDepth)) / d - r : MAX_STEP_RISER
    const riser = Math.min(n, MAX_STEP_RISER)
    risers.push(riser)
    rise += riser
  }
  return risers
}

/** Height of every row above the first, for C value tiers (computed once per tier object). */
const cValueRiseCache = new WeakMap<RakeTier, number[]>()

function cValueRises(tier: RakeTier): number[] {
  let rises = cValueRiseCache.get(tier)
  if (!rises) {
    rises = [0]
    for (const riser of cValueRisers(tier)) rises.push(rises[rises.length - 1] + riser)
    cValueRiseCache.set(tier, rises)
  }
  return rises
}

/**
 * How much higher row number `row` (0 = first row) is than the first row.
 * - constant rake: every step rises riserHeight.
 * - cvalue rake: each step from the C value (cValueRisers).
 * - progressive rake: the step between row 0 and row 1 rises riserHeight, and each next
 *   step a bit more, growing evenly up to topRiserHeight for the last step
 *   (steeper at the top, so the people in the back see over the heads in front).
 *
 * Example: 25 rows, 0.40 m at the bottom, 0.55 m at the top -> each step is ~6.5 mm taller
 * than the one below; the last row ends 11.4 m up instead of 9.6 m.
 */
export function rowRise(tier: RakeTier, row: number): number {
  if (tier.rake === 'cvalue') return cValueRises(tier)[Math.max(0, Math.min(row, tier.rows - 1))]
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

/** Overhang (approved 2026-12-06): an upper tier reaches forward at most 10 m… */
export const MAX_OVERHANG = 10
/** …and over at most half the depth of the tier below. */
export const MAX_OVERHANG_FRACTION = 0.5
/**
 * How thick the concrete is under a row that hangs over the tier below (overhang).
 * Must be taller than the tallest step (0.8 m), so the hanging rows stay joined.
 */
export const OVERHANG_THICKNESS = 1
/** With an overhang, at least 3 m of free space above the top step of the tier below… */
export const OVERHANG_HEADROOM = 3
/** …so the first row above must be at least 4 m up (3 m free + 1 m of concrete). */
export const OVERHANG_MIN_GAP = OVERHANG_HEADROOM + OVERHANG_THICKNESS

/** How far (in meters) a tier may reach forward over `below`. */
export function maxOverhang(below: Pick<Tier, 'rows' | 'rowDepth'>): number {
  return Math.min(MAX_OVERHANG, below.rows * below.rowDepth * MAX_OVERHANG_FRACTION)
}

/** Boxes (camarotes, phase 11): free height inside, from the floor to the concrete above. */
export const BOX_CLEAR_HEIGHT = 3
/** How deep the box band goes into the tier above, from its front. */
export const BOX_DEPTH = 5
/** Narrowest band worth drawing (when the tier above is too shallow for BOX_DEPTH). */
export const BOX_MIN_DEPTH = 2.5
/** With boxes, the first row above must be at least 4 m up: 3 m of box + 1 m of concrete. */
export const BOX_MIN_GAP = BOX_CLEAR_HEIGHT + OVERHANG_THICKNESS

/**
 * Where the boxes of a tier are, seen from the side (distances from the field line, heights
 * above the grass): from `from` to `to`, floor at the height of the last step of the tier
 * below, ceiling BOX_CLEAR_HEIGHT above it.
 */
export interface BoxBand {
  from: number
  to: number
  floor: number
  ceiling: number
  style: NonNullable<Tier['boxes']>['style']
}

/** A tier with absolute values, ready for capacity and drawing. */
export type ResolvedTier = Tier & {
  /** Only for an overhanging tier: where the tier below ends. Rows in front of it hang (see standGeometry). */
  supportFrom?: number
  /** Only for a tier with boxes that fit: where the box band is. */
  boxBand?: BoxBand
  /**
   * Phase 26: the tier as it is at a side with its own rows, rake or setback (resolved again with
   * that side's changes). Use tierAt() to read it.
   */
  at?: Partial<Record<PlacementKey, ResolvedTier>>
}

/** A tier and its own versions at each side (phase 26): for maxima over the whole stadium. */
export function tierVersions(tier: ResolvedTier): ResolvedTier[] {
  return tier.at ? [tier, ...Object.values(tier.at)] : [tier]
}

/** A tier as it is at one placement: the side's own version (phase 26) or the tier itself. */
export function tierAt(tier: ResolvedTier, placement: SectionPlacement): ResolvedTier {
  return tier.at?.[sideKey(placement)] ?? tier
}

/**
 * Returns the tiers sorted by level, with absolute setback and baseHeight.
 * The lowest tier is returned unchanged (same object), so its 3D geometry
 * is not rebuilt when only an upper tier changes.
 *
 * Overhang rules are applied here, so the drawing is always sensible even if the
 * tier below gets smaller later: the overhang is cut to maxOverhang(below), and an
 * overhanging tier (or a tier with boxes) keeps at least 4 m above the tier below.
 */
export function resolveTiers(tiers: readonly Tier[]): ResolvedTier[] {
  const resolved = resolveStack(tiers)
  const sides = sidesWithOverrides(tiers)
  if (sides.length === 0) return resolved
  // Phase 26: each side with its own measures gets its own resolved version of the tiers: the tier
  // with the override and every tier above it (they stand on it). The others stay the same object.
  const atSides = sides.map((side) => {
    const changed = tiers.filter((tier) => activeOverride(tier, side) !== undefined)
    const lowest = Math.min(...changed.map((tier) => tier.level))
    return { side, lowest, tiers: resolveStack(tiers.map((tier) => applyOverride(tier, activeOverride(tier, side)))) }
  })
  const versionAt = (side: Side, i: number): ResolvedTier => {
    const own = atSides.find((entry) => entry.side === side)
    return own && resolved[i].level >= own.lowest ? own.tiers[i] : resolved[i]
  }
  const sources = cornerSources(tiers, resolved, sides, versionAt)
  return resolved.map((tier, i) => {
    const at: NonNullable<ResolvedTier['at']> = {}
    for (const { side, lowest, tiers: atSide } of atSides) {
      if (tier.level >= lowest) at[side] = atSide[i]
    }
    if (Object.keys(at).length === 0) return tier
    // A corner next to a side with its own measures copies one of its sides whole (cornerSources).
    for (const [corner, side] of sources) {
      const own = at[side]
      if (own) at[corner] = own
    }
    return { ...tier, at }
  })
}

/** The two sides a corner is between, in the order of its plan path (see standGeometry cornerTransform). */
export const CORNER_SIDES: Record<Corner, readonly [Side, Side]> = {
  ne: ['east', 'north'],
  nw: ['north', 'west'],
  sw: ['west', 'south'],
  se: ['south', 'east'],
}

/**
 * Phase 26, step 6: the side each corner next to a different side copies, the same for every tier
 * of the stack (so the tiers of the corner stand on each other). Like in real stadiums, the corner
 * is never a mix of the two sides (that made its rows climb and bend): it goes on with one side,
 * rows level and as deep as there, and where it meets the other side the stand simply ends (the
 * end caps of both sections close it). The dominant side is:
 *   1. the one built in more tiers (a "D": the tall sides go round the corner, not the low one);
 *   2. then the one whose stand ends farther back, in the lowest tier where the two differ;
 *   3. then the first of the corner's path.
 */
function cornerSources(
  tiers: readonly Tier[],
  resolved: readonly ResolvedTier[],
  sides: readonly PlacementKey[],
  versionAt: (side: Side, i: number) => ResolvedTier,
): [Corner, Side][] {
  const built = (side: Side) =>
    tiers.filter((tier) => tier.sections.some((section) => section.enabled && sideKey(section.placement) === side)).length
  const sources: [Corner, Side][] = []
  for (const [corner, [first, second]] of Object.entries(CORNER_SIDES) as [Corner, readonly [Side, Side]][]) {
    if (!sides.includes(first) && !sides.includes(second)) continue
    let side: Side = first
    if (built(first) !== built(second)) {
      side = built(first) > built(second) ? first : second
    } else {
      const i = resolved.findIndex((_, k) => versionAt(first, k) !== versionAt(second, k))
      if (i >= 0 && tierBackEdge(versionAt(second, i)) > tierBackEdge(versionAt(first, i)) + 1e-9) side = second
    }
    sources.push([corner, side])
  }
  return sources
}

/** resolveTiers without the sides (the stack of tiers, phase 4). */
function resolveStack(tiers: readonly Tier[]): ResolvedTier[] {
  const sorted = [...tiers].sort((a, b) => a.level - b.level)
  const resolved: ResolvedTier[] = []
  for (const tier of sorted) {
    const below = resolved[resolved.length - 1]
    if (!below) {
      resolved.push(tier)
      continue
    }
    const relativeSetback = Math.max(tier.setback, -maxOverhang(below))
    const overhangs = relativeSetback < 0
    const needsGap = overhangs || tier.boxes !== undefined
    const gap = needsGap ? Math.max(tier.baseHeight, OVERHANG_MIN_GAP, tier.boxes ? BOX_MIN_GAP : 0) : tier.baseHeight
    const backOfBelow = tierBackEdge(below)
    const setback = backOfBelow + relativeSetback
    const next: ResolvedTier = {
      ...tier,
      setback,
      baseHeight: tierTopHeight(below) + gap,
      ...(overhangs ? { supportFrom: backOfBelow } : {}),
    }
    if (tier.boxes) {
      // The boxes start right behind the last row below (or at the front of this tier, if it is set back),
      // and go BOX_DEPTH into this tier, keeping at least 1 m of it behind them.
      const from = Math.max(backOfBelow, setback)
      const to = Math.min(from + BOX_DEPTH, tierBackEdge(next) - 1)
      const floor = tierTopHeight(below)
      if (to - from >= BOX_MIN_DEPTH) {
        next.boxBand = { from, to, floor, ceiling: floor + BOX_CLEAR_HEIGHT, style: tier.boxes.style }
      }
    }
    resolved.push(next)
  }
  return resolved
}
