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
import { isSectionBuilt, type PlanLayout, resolvePlanLayout, ringLines } from './sectionPlan'
import type { Section, SectionPlacement, StadiumSpec, Tier } from './spec'
import { cValueRisers, SEATED_EYE_HEIGHT, tierTopHeight } from './tierLayout'
import { TIER_LIMITS } from './tierLimits'

/**
 * How much the pitch is lowered when the track goes (the whole stadium stands this much higher above
 * the grass): 1,80 m. REFERENCIAS.md §6, "Reforma que tirou a pista de atletismo" [Secundária].
 * Less if the panel limit of the lower base height (TIER_LIMITS.lowerBaseHeight) would be passed.
 */
export const PITCH_DROP = 1.8
/**
 * Height of the first row above the (lowered) grass: 1 m, the same as the default lower tier
 * (a look, not a REFERENCIAS.md number). Lower if the old tier itself started lower.
 */
export const FRONT_RING_BASE = 1
/** The C value every row of the ring must reach, everywhere: 60 mm, REFERENCIAS.md §1 "Valor C" [Norma] (FIFA 2.3). */
export const RING_MIN_C_VALUE = 60
/** The best C value the ring is built for when there is height to spare: 120 mm, the top of the panel options (REFERENCIAS.md §1). */
const RING_MAX_C_VALUE = 120
/** Steps of the automatic search for the first row (a look: the panel slider moves 0,5 m too). */
const FRONT_STEP = 0.5

type FrontRingSpec = NonNullable<StadiumSpec['layout']['frontRing']>
type OvalTier = NonNullable<FrontRingSpec['oval']>

/** Rounds to centimeters (the spec keeps heights like 2,8, not 2,8000000000000003). */
function centimeters(value: number): number {
  return Math.round(value * 100) / 100
}

/** The nearest the ring may come when it is turned on: the runoff strip (the real distance is searched, remodel). */
export function defaultFrontRingSetback(spec: Pick<StadiumSpec, 'field'>): number {
  return Math.min(TIER_LIMITS.lowerSetback.max, spec.field.runoff)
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

/** The three kinds of place around the ring: along the touchlines, behind the goals, and the corners. */
export type RingArea = 'side' | 'end' | 'corner'

function areaOf(placement: SectionPlacement): RingArea {
  if (placement.kind === 'corner') return 'corner'
  return placement.side === 'north' || placement.side === 'south' ? 'end' : 'side'
}

/** The ring measured with its fronts: the narrowest place, and the deepest place of each area (front to back, m). */
interface RingSize {
  narrowest: number
  widest: Record<RingArea, number>
}

function measureRing(spec: Pick<StadiumSpec, 'field'>, layout: PlanLayout, sections: readonly Section[]): RingSize {
  let narrowest = Number.POSITIVE_INFINITY
  const widest: Record<RingArea, number> = { side: 0, end: 0, corner: 0 }
  for (const section of sections) {
    if (!isSectionBuilt(section, layout)) continue
    const area = areaOf(section.placement)
    const { front, back } = ringLines(section.placement, spec.field, layout)
    front.forEach(([x, z], k) => {
      const width = Math.hypot(back[k][0] - x, back[k][1] - z)
      narrowest = Math.min(narrowest, width)
      widest[area] = Math.max(widest[area], width)
    })
  }
  return { narrowest: Number.isFinite(narrowest) ? narrowest : 0, widest }
}

/**
 * The narrowest place of the ring (m): the shortest distance, over every built section, between its
 * front line (the field shape at its fronts) and its back line (the old oval). The rows are at least as
 * deep as the tier says there.
 */
export function narrowestRing(spec: StadiumSpec): number {
  const layout = resolvePlanLayout(spec)
  const lower = spec.tiers.find((tier) => tier.level === 0)
  if (!layout.ring || !lower) return 0
  return measureRing(spec, layout, lower.sections).narrowest
}

/**
 * C value (mm) of each row (row 0 = Infinity: nobody in front) for steps rising `rises` (height of each
 * row over the first), the first row `base` above the grass, `front` from the field line and each row
 * `depth` deep. The same formula as viewQuality.ts rowCValues (Green Guide 12.3, REFERENCIAS.md §1).
 */
export function cValuesAt(rises: readonly number[], base: number, front: number, depth: number): number[] {
  const values = [Number.POSITIVE_INFINITY]
  for (let row = 1; row < rises.length; row++) {
    const d = front + (row - 0.5) * depth
    const r = base + rises[row - 1] + SEATED_EYE_HEIGHT
    const n = rises[row] - rises[row - 1]
    values.push(d > 0 ? ((d * (n + r)) / (d + depth) - r) * 1000 : 0)
  }
  return values
}

/** Height of every row over the first, for a C value rake (tierLayout.ts cValueRisers). */
function risesOf(tier: Tier): number[] {
  const rises = [0]
  for (const riser of cValueRisers(tier)) rises.push(rises[rises.length - 1] + riser)
  return rises
}

/**
 * The ring tier for given fronts (or null if the C value cannot reach RING_MIN_C_VALUE behind the goals
 * within the height): the steps are a C value rake made for behind the goals, where the rows are
 * deepest (tier setback = front there, rowDepth = depth there), with the largest C value that fits under
 * the old top; the first row goes up (from `start`) to take what is left, so the top stays exactly there.
 */
function ringTier(lower: Tier, rows: number, end: number, endDepth: number, start: number, top: number): Tier | null {
  const shaped = (cValue: number, baseHeight: number): Tier => {
    const { cValue: _old, ...rest } = lower
    return { ...rest, setback: end, rows, rowDepth: endDepth, rake: 'cvalue', cValue, baseHeight }
  }
  // The top for a base: base + the rise of its steps (more base, a bit more rise: it only grows).
  const topOf = (cValue: number, base: number) => base + risesOf(shaped(cValue, base))[rows - 1]
  if (topOf(RING_MIN_C_VALUE, start) > top + 1e-6) return null
  let cValue = RING_MIN_C_VALUE
  while (cValue < RING_MAX_C_VALUE && topOf(cValue + 1, start) <= top + 1e-6) cValue++
  // The base that puts the top exactly at the old top (bisection: topOf grows with the base).
  let low = start
  let high = top
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2
    if (topOf(cValue, mid) > top) high = mid
    else low = mid
  }
  return shaped(cValue, low)
}

/** Rows, steps and fronts of the ring for a stadium whose lower tier was the old oval: see remodel. */
interface RingChoice {
  tier: Tier
  side: number
}

/**
 * The ring (phase 42, the owner's choice of 2026-12-18): the first row as near the field as the view
 * allows, on its own in each area. Searches the fronts (behind the goals, `end`, and along the
 * touchlines, `side`, never nearer than `nearest`) in steps of FRONT_STEP, smallest total first;
 * for each, the rows (as many as fit at the narrowest place with the old row depth), the steps (C value
 * rake behind the goals, ringTier) and the C value along the touchlines and in the corners with those
 * same steps. The first one where every area reaches RING_MIN_C_VALUE wins.
 */
function chooseRing(spec: StadiumSpec, probe: StadiumSpec, lower: Tier, oval: OvalTier, nearest: number, top: number): RingChoice | null {
  const base = resolvePlanLayout(probe)
  if (!base.ring) return null
  const start = Math.min(FRONT_RING_BASE, oval.baseHeight)
  const far = TIER_LIMITS.lowerSetback.max
  const candidates: [number, number][] = []
  for (let end = nearest; end <= far + 1e-9; end += FRONT_STEP) {
    for (let side = nearest; side <= end + 1e-9; side += FRONT_STEP) candidates.push([end, side])
  }
  candidates.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[1] - b[1])
  for (const [end, side] of candidates) {
    const layout: PlanLayout = { ...base, ring: { ...base.ring, front: end, side } }
    const size = measureRing(spec, layout, lower.sections)
    const rows = Math.min(TIER_LIMITS.rows.max, Math.floor(size.narrowest / oval.rowDepth + 1e-9))
    if (rows < TIER_LIMITS.rows.min) continue
    const tier = ringTier(lower, rows, end, size.widest.end / rows, start, top)
    if (!tier) continue
    const rises = risesOf(tier)
    const sideC = Math.min(...cValuesAt(rises, tier.baseHeight, side, size.widest.side / rows))
    const cornerC = Math.min(...cValuesAt(rises, tier.baseHeight, Math.min(side, end), size.widest.corner / rows))
    if (sideC >= RING_MIN_C_VALUE - 1e-6 && cornerC >= RING_MIN_C_VALUE - 1e-6) return { tier, side }
  }
  return null
}

/**
 * The ring for a stadium whose lower tier was the old oval (`oval`), never nearer the field than
 * `nearest`: chooseRing, raised by the lowered pitch (`lift`). Its back ends where the old oval ended,
 * at the old top (plus the lift, which raises the whole stadium over the grass). If no front gives every
 * row the C value (a very shallow old oval), the old lower tier stays, only without the track.
 */
function remodel(spec: StadiumSpec, oval: OvalTier, nearest: number, lift: number): StadiumSpec {
  const lowerIndex = spec.tiers.findIndex((tier) => tier.level === 0)
  const lower = spec.tiers[lowerIndex]
  const frontRing: FrontRingSpec = { setback: nearest, lift, oval }
  // The plan with one row, to measure the ring (the old oval does not depend on the new rows).
  const probe: StadiumSpec = {
    ...spec,
    layout: { ...spec.layout, track: { ...spec.layout.track, enabled: false }, frontRing },
    tiers: spec.tiers.map((tier, i) => (i === lowerIndex ? { ...tier, setback: nearest, rows: 1 } : tier)),
  }
  const choice = chooseRing(spec, probe, lower, oval, nearest, tierTopHeight(oval) + lift)
  if (!choice) {
    const { frontRing: _none, ...layout } = probe.layout
    return { ...probe, layout }
  }
  return {
    ...probe,
    layout: { ...probe.layout, frontRing: { ...frontRing, sideSetback: choice.side } },
    tiers: spec.tiers.map((tier, i) => (i === lowerIndex ? choice.tier : tier)),
  }
}

/**
 * The C value of every row in each area of the ring (mm), for the checks and the seat map: the ring's
 * steps seen from that area's front and its deepest rows. Behind the goals it is the tier's own C value
 * rake; along the touchlines and in the corners the same steps, nearer the field and less deep.
 */
export function ringAreaCValues(spec: Pick<StadiumSpec, 'layout' | 'tiers' | 'field'>): Record<RingArea, number[]> | undefined {
  const lower = spec.tiers.find((tier) => tier.level === 0)
  const layout = resolvePlanLayout(spec)
  if (!lower || !layout.ring || !hasFrontRing(spec)) return undefined
  const { widest } = measureRing(spec, layout, lower.sections)
  const rises = risesOf(lower)
  const at = (front: number, width: number) => cValuesAt(rises, lower.baseHeight, front, width / lower.rows)
  return {
    end: at(layout.ring.front, widest.end),
    side: at(layout.ring.side, widest.side),
    corner: at(Math.min(layout.ring.side, layout.ring.front), widest.corner),
  }
}

/** The area of a section of the ring (for the seat map). */
export function ringArea(placement: SectionPlacement): RingArea {
  return areaOf(placement)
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
    if (!lower || lowerHasOwnSides(spec)) return spec
    const nearest = Math.min(TIER_LIMITS.lowerSetback.max, Math.max(spec.field.runoff, setback ?? defaultFrontRingSetback(spec)))
    const room = TIER_LIMITS.lowerBaseHeight.max - lower.baseHeight
    return remodel(spec, ovalOf(lower), nearest, centimeters(Math.max(0, Math.min(PITCH_DROP, room))))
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

/** Whether a side of the lower tier has its own measures (phase 26): then the ring, whose rows go all the way round, cannot be built. */
export function lowerHasOwnSides(spec: Pick<StadiumSpec, 'tiers'>): boolean {
  return spec.tiers.some((tier) => tier.level === 0 && tier.sections.some((section) => section.override !== undefined))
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
