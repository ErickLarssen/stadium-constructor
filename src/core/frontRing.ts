// Remodeled lower ring of an oval (phase 35, redone in phase 42 at the owner's request): the athletics
// track is taken out and the lower tier itself is rebuilt, like the stadium renovations that removed the
// track (REFERENCIAS.md §6). It is ONE ring, not a new one in front of the old:
//   - its first row comes to the field, in the field's shape (straight sides, a 90° arc at each corner);
//   - its last row stays where the old oval ended, at the same height, so the upper tiers do not move;
//   - the rows in between go from one shape to the other little by little (sectionPlan.ts ringPlan).
// Every row goes all the way round, so the top is level (the owner's choice, "jeito 1", 2026-12-18): the
// steps are as deep as the tier says where the ring is narrowest (in the middle of the touchlines) and
// deeper behind the goals and in the corners.
//
// In the spec: the lower tier IS the remodeled tier (setback = its front, rows, rake, height), and
// layout.frontRing keeps the old lower tier (oval) to draw the old oval and to give it back when off.
// Pure functions: no React, no three.js.

import { activeFrontRing } from './ovalLayout'
import { isSectionBuilt, resolvePlanLayout, ringLines } from './sectionPlan'
import type { StadiumSpec, Tier } from './spec'
import { tierTopHeight } from './tierLayout'
import { TIER_LIMITS } from './tierLimits'

/**
 * Height of the first row above the (lowered) grass: 1 m, the same as the default lower tier
 * (a look, not a REFERENCIAS.md number). Lower if the old tier itself started lower.
 */
export const FRONT_RING_BASE = 1

type FrontRingSpec = NonNullable<StadiumSpec['layout']['frontRing']>
type OvalTier = NonNullable<FrontRingSpec['oval']>

/** Rounds to centimeters (the spec keeps heights like 2,8, not 2,8000000000000003). */
function centimeters(value: number): number {
  return Math.round(value * 100) / 100
}
/** Rounds to millimeters (risers: the top of the ring must stay where it was). */
function millimeters(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** First row of the ring when it is turned on: where the lower tier's first row is (without the track it would be there). */
export function defaultFrontRingSetback(spec: Pick<StadiumSpec, 'tiers' | 'field'>): number {
  const lower = spec.tiers.find((tier) => tier.level === 0)
  return Math.min(TIER_LIMITS.lowerSetback.max, Math.max(spec.field.runoff, lower?.setback ?? spec.field.runoff))
}

/** The measures of the lower tier that the remodeling changes (kept to give them back). */
function ovalOf(lower: Tier): OvalTier {
  return {
    setback: lower.setback,
    rows: lower.rows,
    rowDepth: lower.rowDepth,
    rake: lower.rake,
    riserHeight: lower.riserHeight,
    topRiserHeight: lower.topRiserHeight,
    ...(lower.cValue !== undefined ? { cValue: lower.cValue } : {}),
    baseHeight: lower.baseHeight,
  }
}

/**
 * The narrowest place of the ring (m): the shortest distance, over every built section, between its
 * front line (the field shape at its front) and its back line (the old oval). The rows are as deep as
 * the tier says there.
 */
export function narrowestRing(spec: StadiumSpec): number {
  const layout = resolvePlanLayout(spec)
  const lower = spec.tiers.find((tier) => tier.level === 0)
  if (!layout.ring || !lower) return 0
  let narrowest = Number.POSITIVE_INFINITY
  for (const section of lower.sections) {
    if (!isSectionBuilt(section, layout)) continue
    const { front, back } = ringLines(section.placement, spec.field, layout)
    front.forEach(([x, z], k) => {
      narrowest = Math.min(narrowest, Math.hypot(back[k][0] - x, back[k][1] - z))
    })
  }
  return Number.isFinite(narrowest) ? narrowest : 0
}

/**
 * The ring for a stadium whose lower tier was the old oval (`oval`): front at `setback`, as many rows
 * as fit at the narrowest place, a constant rake that ends at the old top (so nothing above moves).
 */
function remodel(spec: StadiumSpec, oval: OvalTier, setback: number): StadiumSpec {
  const lowerIndex = spec.tiers.findIndex((tier) => tier.level === 0)
  const lower = spec.tiers[lowerIndex]
  // lift (phase 35: the stand raised over a lowered pitch) is 0: the top stays where it was (phase 42).
  const frontRing: FrontRingSpec = { setback, lift: 0, oval }
  // First the plan with one row, to measure the ring (the old oval does not depend on the new rows).
  const probe: StadiumSpec = {
    ...spec,
    layout: { ...spec.layout, track: { ...spec.layout.track, enabled: false }, frontRing },
    tiers: spec.tiers.map((tier, i) => (i === lowerIndex ? { ...tier, setback, rows: 1 } : tier)),
  }
  const rows = Math.max(1, Math.min(TIER_LIMITS.rows.max, Math.floor(narrowestRing(probe) / oval.rowDepth + 1e-9)))
  const top = tierTopHeight(oval)
  const start = Math.min(FRONT_RING_BASE, oval.baseHeight)
  // Constant rake: the last step ends at the old top (tierTopHeight = base + (rows − 1) · riser). The
  // riser is rounded to millimeters and the base takes the rest, so the top stays where it was.
  const riser =
    rows > 1 ? millimeters(Math.min(TIER_LIMITS.riserHeight.max, Math.max(TIER_LIMITS.riserHeight.min, (top - start) / (rows - 1)))) : lower.riserHeight
  const baseHeight = Math.max(0, millimeters(top - (rows - 1) * riser))
  const { cValue: _cValue, ...rest } = lower
  const remodeled: Tier = { ...rest, setback, rows, rowDepth: oval.rowDepth, rake: 'constant', riserHeight: riser, topRiserHeight: riser, baseHeight }
  return { ...probe, tiers: spec.tiers.map((tier, i) => (i === lowerIndex ? remodeled : tier)) }
}

/**
 * Turns the remodeled lower ring on or off (the panel option). On: only in an oval with the track on;
 * the track goes away, the lower tier is rebuilt (remodel) and the old one is kept in frontRing.oval.
 * Off: the old lower tier and the track come back, so on then off gives the same stadium.
 */
export function withFrontRing(spec: StadiumSpec, on: boolean, setback?: number): StadiumSpec {
  const ring = spec.layout.frontRing
  if (on) {
    if (ring || spec.layout.shape !== 'oval' || !spec.layout.track.enabled) return spec
    const lower = spec.tiers.find((tier) => tier.level === 0)
    if (!lower) return spec
    const front = Math.min(TIER_LIMITS.lowerSetback.max, Math.max(spec.field.runoff, setback ?? defaultFrontRingSetback(spec)))
    return remodel(spec, ovalOf(lower), front)
  }
  if (!ring?.oval) return spec
  const oval = ring.oval
  const { frontRing: _removed, ...layout } = spec.layout
  return {
    ...spec,
    layout: { ...layout, track: { ...layout.track, enabled: true } },
    tiers: spec.tiers.map((tier) => {
      if (tier.level !== 0) return tier
      const { cValue: _cValue, ...rest } = tier
      return { ...rest, ...oval }
    }),
  }
}

/** Moves the front of the ring (the panel slider): the ring is built again from the old oval. */
export function withFrontRingSetback(spec: StadiumSpec, meters: number): StadiumSpec {
  if (!spec.layout.frontRing?.oval) return spec
  return withFrontRing(withFrontRing(spec, false), true, meters)
}

/**
 * Stadiums saved with the ring of phase 35 (a new ring in front of the old one; no frontRing.oval): the
 * lower tier there is the old oval raised by `lift`. Opened as the remodeled ring of phase 42, with the
 * same front distance.
 */
export function upgradeFrontRing(spec: StadiumSpec): StadiumSpec {
  const ring = spec.layout.frontRing
  if (!ring || ring.oval) return spec
  const { frontRing: _old, ...layout } = spec.layout
  const plain: StadiumSpec = {
    ...spec,
    layout: { ...layout, track: { ...layout.track, enabled: true } },
    tiers: spec.tiers.map((tier) => (tier.level === 0 ? { ...tier, baseHeight: centimeters(Math.max(0, tier.baseHeight - ring.lift)) } : tier)),
  }
  if (plain.layout.shape !== 'oval') return plain
  return withFrontRing(plain, true, ring.setback)
}

/** Whether the ring is drawn (an oval with both ends following it, phase 35). */
export function hasFrontRing(spec: Pick<StadiumSpec, 'layout'>): boolean {
  return activeFrontRing(spec)?.oval !== undefined
}

/** What is around the field of an oval (phase 35 panel): the athletics track, nothing, or the remodeled lower ring. */
export type TrackMode = 'track' | 'none' | 'ring'

export function trackMode(spec: Pick<StadiumSpec, 'layout'>): TrackMode {
  if (spec.layout.frontRing) return 'ring'
  return spec.layout.track.enabled ? 'track' : 'none'
}
