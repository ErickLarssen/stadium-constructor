// New lower ring in front of the oval (phase 35): the athletics track is taken out and new rows
// are built between the field and the old oval, like the stadium renovations that removed the
// track (REFERENCIAS.md §6). Pure functions: no React, no three.js.
//
// How it works:
//   - The old oval does not move: it keeps the place it had with the track (ovalLayout.ts
//     ovalKeepOut). Turning the ring on lowers the pitch by PITCH_DROP: in the spec, the old lower
//     tier is raised that much above the grass (withFrontRing), and the new rows start low
//     (FRONT_RING_BASE).
//   - The new rows follow the field like the "rounded" shape: straight along the sides, a 90° arc
//     around each field corner (a rectangle with rounded corners, close to the field).
//   - Each new row stops where its back edge would come within FRONT_RING_GAP of the front of the
//     old oval (a walkway is left there). The oval is farther away behind the goals and in the
//     corners, so the new ring is deep there and shallow along the touchlines.
//   - No new row is as high as the first old row: the new ring ends below it.
// The new rows copy the depth, rake and aisles of the lower tier.

import { SEAT_WIDTH } from './constants'
import { activeFrontRing } from './ovalLayout'
import { isSectionBuilt, legLength, resolvePlanLayout, type SeatLeg } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { nthRoot } from './superellipse'
import { resolveTiers, rowRise } from './tierLayout'
import { TIER_LIMITS } from './tierLimits'

/**
 * How much the pitch is lowered (the old tiers are raised this much above the grass): 1,80 m.
 * REFERENCIAS.md §6, "Reforma que tirou a pista de atletismo" [Secundária].
 */
export const PITCH_DROP = 1.8
/** Walkway between the back of the new rows and the front of the old oval: REFERENCIAS.md §3 "Corredor mínimo" (1,2 m) [Norma] (FIFA 2.3). */
export const FRONT_RING_GAP = 1.2
/**
 * Height of the first new row above the (lowered) grass: 1 m, the same as the default lower tier
 * (a look, not a REFERENCIAS.md number). Lower if the old tier itself started lower.
 */
export const FRONT_RING_BASE = 1
/** Pieces of a row shorter than one seat are left out (they would hold no seat). */
const MIN_PIECE = SEAT_WIDTH
/** Samples of each corner arc used to find where it crosses the oval (then refined by bisection). */
const ARC_SAMPLES = 64
const BISECTION_STEPS = 24

/** One row of the new ring in one section, in the section's local frame. */
export interface FrontRingRow {
  /** Row number (0 = first, next to the field). */
  index: number
  /** Distance from the field line to the middle of the step (where the seats are). */
  d: number
  /** Distance from the field line to the back edge of the step. */
  dBack: number
  /** Height of the step's floor above the grass. */
  y: number
  /** Where the seats go: the pieces of the row that fit inside the oval. */
  legs: SeatLeg[]
}

export interface FrontRingSection {
  placement: SectionPlacement
  /** Only the rows that have something in this section. */
  rows: FrontRingRow[]
}

export interface FrontRing {
  /** The new ring as a tier: the lower tier's measures, its own setback, base height and number of rows. */
  tier: Tier
  /** Height of the first row of the old oval (no new row reaches it). */
  oldFront: number
  sections: FrontRingSection[]
}

/** Rounds to centimeters (the spec keeps heights like 2,8, not 2,8000000000000003). */
function centimeters(value: number): number {
  return Math.round(value * 100) / 100
}

/** First row of the new ring when it is turned on: where the lower tier's first row is (without the track it would be there). */
export function defaultFrontRingSetback(spec: Pick<StadiumSpec, 'tiers' | 'field'>): number {
  const lower = spec.tiers.find((tier) => tier.level === 0)
  return Math.min(TIER_LIMITS.lowerSetback.max, Math.max(spec.field.runoff, lower?.setback ?? spec.field.runoff))
}

/**
 * Turns the new lower ring on or off (the panel option). On: only in an oval with the track on;
 * the track goes away and the lower tier is raised PITCH_DROP (less if the panel limit of its base
 * height is reached; the amount is kept in frontRing.lift). Off: the track comes back and the lower
 * tier goes back down by the same amount, so on then off gives the same stadium.
 */
export function withFrontRing(spec: StadiumSpec, on: boolean): StadiumSpec {
  const ring = spec.layout.frontRing
  if (on) {
    if (ring || spec.layout.shape !== 'oval' || !spec.layout.track.enabled) return spec
    const lower = spec.tiers.find((tier) => tier.level === 0)
    const room = lower ? TIER_LIMITS.lowerBaseHeight.max - lower.baseHeight : 0
    const lift = centimeters(Math.max(0, Math.min(PITCH_DROP, room)))
    return {
      ...spec,
      layout: { ...spec.layout, track: { ...spec.layout.track, enabled: false }, frontRing: { setback: defaultFrontRingSetback(spec), lift } },
      tiers: spec.tiers.map((tier) => (tier.level === 0 ? { ...tier, baseHeight: centimeters(tier.baseHeight + lift) } : tier)),
    }
  }
  if (!ring) return spec
  const { frontRing: _removed, ...layout } = spec.layout
  return {
    ...spec,
    layout: { ...layout, track: { ...layout.track, enabled: true } },
    tiers: spec.tiers.map((tier) => (tier.level === 0 ? { ...tier, baseHeight: centimeters(Math.max(0, tier.baseHeight - ring.lift)) } : tier)),
  }
}

/**
 * How many rows the new ring has: every row whose floor stays below `top` (the first old row),
 * up to the panel limit. The rake is the lower tier's, so each candidate is checked with its own
 * number of rows (a progressive rake depends on it).
 */
export function frontRingRowCount(tier: Omit<Tier, 'rows'>, top: number): number {
  let count = 0
  for (let rows = 1; rows <= TIER_LIMITS.rows.max; rows++) {
    const candidate = { ...tier, rows }
    if (candidate.baseHeight + rowRise(candidate, rows - 1) >= top - 1e-9) break
    count = rows
  }
  return count
}

/** Where the new rows must stay: inside this superellipse (world x, z), the old oval's front minus the walkway. */
interface OvalLimit {
  a: number
  b: number
  n: number
}

function inside(limit: OvalLimit, x: number, z: number): boolean {
  if (limit.a <= 0 || limit.b <= 0) return false
  return (Math.abs(x) / limit.a) ** limit.n + (Math.abs(z) / limit.b) ** limit.n <= 1 + 1e-12
}

/** The pieces of a side row (a straight line at local z = d) whose back edge (local z = dBack) is inside the limit. */
function sideLegs(placement: Extract<SectionPlacement, { kind: 'side' }>, field: StadiumSpec['field'], limit: OvalLimit, d: number, dBack: number): SeatLeg[] {
  const alongX = placement.side === 'east' || placement.side === 'west'
  // World: across = how far out the back edge is; the row runs along the other axis.
  const across = (alongX ? field.width : field.length) / 2 + dBack
  const acrossSemi = alongX ? limit.b : limit.a
  const alongSemi = alongX ? limit.a : limit.b
  if (across >= acrossSemi) return []
  const reach = alongSemi * nthRoot(Math.max(0, 1 - (across / acrossSemi) ** limit.n), limit.n)
  const half = Math.min((alongX ? field.length : field.width) / 2, reach)
  if (2 * half < MIN_PIECE) return []
  return [{ kind: 'line', start: [-half, d], end: [half, d] }]
}

/** The pieces of a corner row (an arc of radius d around the field corner) whose back edge is inside the limit. */
function cornerLegs(placement: SectionPlacement, field: StadiumSpec['field'], limit: OvalLimit, d: number, dBack: number): SeatLeg[] {
  const transform = sectionTransform(placement, field)
  const ok = (theta: number) => {
    // Local point of the arc (meshBuilder arcPath): [r·sin θ, r·cos θ].
    const [x, , z] = applyTransform(transform, [dBack * Math.sin(theta), 0, dBack * Math.cos(theta)])
    return inside(limit, x, z)
  }
  const edge = (from: number, to: number) => {
    // Bisection between an angle inside (from) and one outside (to).
    let good = from
    let bad = to
    for (let step = 0; step < BISECTION_STEPS; step++) {
      const middle = (good + bad) / 2
      if (ok(middle)) good = middle
      else bad = middle
    }
    return good
  }
  const legs: SeatLeg[] = []
  let start: number | null = ok(0) ? 0 : null
  let previous = 0
  for (let k = 1; k <= ARC_SAMPLES; k++) {
    const theta = (k / ARC_SAMPLES) * (Math.PI / 2)
    const now = ok(theta)
    if (now && start === null) start = edge(theta, previous)
    if (!now && start !== null) {
      legs.push({ kind: 'arc', radius: d, from: start, to: edge(previous, theta) })
      start = null
    }
    previous = theta
  }
  if (start !== null) legs.push({ kind: 'arc', radius: d, from: start, to: Math.PI / 2 })
  return legs.filter((leg) => legLength(leg) >= MIN_PIECE)
}

/** The new lower ring of a stadium (phase 35), or null when it is off or does not apply. */
export function buildFrontRing(spec: StadiumSpec): FrontRing | null {
  const ring = activeFrontRing(spec)
  const lower = resolveTiers(spec.tiers).find((tier) => tier.level === 0)
  if (!ring || !lower) return null
  const layout = resolvePlanLayout(spec)
  const { field } = spec
  // The old oval's first row starts at d = lower.setback; the new rows stay a walkway in front of it.
  const limit: OvalLimit = {
    a: field.length / 2 + lower.setback + layout.oval.x - FRONT_RING_GAP,
    b: field.width / 2 + lower.setback + layout.oval.z - FRONT_RING_GAP,
    n: layout.exponent,
  }
  const setback = Math.max(field.runoff, ring.setback)
  // The lower tier's measures, without what belongs to its own place (overhang, boxes, own sides).
  const { rows: _rows, at: _at, supportFrom: _support, boxBand: _boxes, ...measures } = lower
  const base = { ...measures, setback, baseHeight: Math.min(FRONT_RING_BASE, centimeters(Math.max(0, lower.baseHeight - ring.lift))) }
  const tier: Tier = { ...base, id: `${lower.id}-front`, rows: frontRingRowCount(base, lower.baseHeight) }
  const sections: FrontRingSection[] = []
  for (const section of lower.sections) {
    if (!isSectionBuilt(section, layout)) continue
    const { placement } = section
    const rows: FrontRingRow[] = []
    for (let index = 0; index < tier.rows; index++) {
      const d = setback + (index + 0.5) * tier.rowDepth
      const dBack = setback + (index + 1) * tier.rowDepth
      const legs = placement.kind === 'side' ? sideLegs(placement, field, limit, d, dBack) : cornerLegs(placement, field, limit, d, dBack)
      if (legs.length > 0) rows.push({ index, d, dBack, y: tier.baseHeight + rowRise(tier, index), legs })
    }
    if (rows.length > 0) sections.push({ placement, rows })
  }
  return { tier, oldFront: lower.baseHeight, sections }
}
