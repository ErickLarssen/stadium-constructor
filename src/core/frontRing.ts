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
import { isSectionBuilt, legLength, type PlanLayout, resolvePlanLayout, type SeatLeg, type SectionPlan, sideLength } from './sectionPlan'
import { sectionRowGaps } from './rowGaps'
import type { RowGap } from './seating'
import type { PlacementKey, Section, SectionPlacement, StadiumSpec, Tier } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { nthRoot } from './superellipse'
import { type ResolvedTier, resolveTiers, rowRise, SEATED_EYE_HEIGHT } from './tierLayout'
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
/** Pieces of a row shorter than 3 seats are left out: they would be loose bits of stand in the corners (a look). */
const MIN_PIECE = 3 * SEAT_WIDTH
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
  /** The pieces of the row that fit inside the oval (the concrete). */
  legs: SeatLeg[]
  /**
   * The whole row (the whole side, or the whole 90° arc): the aisles are laid out on it, so they line
   * up from row to row; the stretches outside `legs` only lose their seats (frontRingRowGaps).
   */
  full: SeatLeg
}

export interface FrontRingSection {
  placement: SectionPlacement
  /** The section of the lower tier in front of which it is built (its sector type and seat model are kept). */
  section: Section
  /** Only the rows that have something in this section. */
  rows: FrontRingRow[]
}

export interface FrontRing {
  /** Where the back edges of the new rows must stay (the old oval's front minus the walkway). */
  limit: OvalLimit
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
export interface OvalLimit {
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

/** The parts of `legs` (a row at d) inside the stretches of `front` (the row in front), without pieces under MIN_PIECE. */
function nestedLegs(legs: readonly SeatLeg[], front: readonly SeatLeg[], d: number): SeatLeg[] {
  const out: SeatLeg[] = []
  for (const leg of legs) {
    for (const other of front) {
      if (leg.kind === 'line' && other.kind === 'line') {
        const from = Math.max(leg.start[0], other.start[0])
        const to = Math.min(leg.end[0], other.end[0])
        if (to - from >= MIN_PIECE) out.push({ kind: 'line', start: [from, d], end: [to, d] })
      } else if (leg.kind === 'arc' && other.kind === 'arc') {
        const from = Math.max(leg.from, other.from)
        const to = Math.min(leg.to, other.to)
        if ((to - from) * d >= MIN_PIECE) out.push({ kind: 'arc', radius: d, from, to })
      }
    }
  }
  return out
}

/** The new lower ring of a stadium (phase 35), or null when it is off or does not apply. */
export function buildFrontRing(spec: Pick<StadiumSpec, 'layout' | 'tiers' | 'field'>): FrontRing | null {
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
  // The lower tier's measures, without what belongs to its own place (overhang, boxes, own sides,
  // TV booths and vomitories stay in the old tier). The tunnel goes on through the new ring to the field.
  const { rows: _rows, at: _at, supportFrom: _support, boxBand: _band, boxes: _boxes, broadcast: _tv, vomitories: _vom, ...measures } = lower
  const base = { ...measures, setback, baseHeight: Math.min(FRONT_RING_BASE, centimeters(Math.max(0, lower.baseHeight - ring.lift))) }
  const tier: Tier = { ...base, id: `${lower.id}-front`, rows: frontRingRowCount(base, lower.baseHeight) }
  const sections: FrontRingSection[] = []
  for (const section of lower.sections) {
    if (!isSectionBuilt(section, layout)) continue
    const { placement } = section
    const rows: FrontRingRow[] = []
    let previous: SeatLeg[] | null = null
    for (let index = 0; index < tier.rows; index++) {
      const d = setback + (index + 0.5) * tier.rowDepth
      const dBack = setback + (index + 1) * tier.rowDepth
      const inOval = placement.kind === 'side' ? sideLegs(placement, field, limit, d, dBack) : cornerLegs(placement, field, limit, d, dBack)
      // Like a real stair, a row only stands where the row in front of it stands: no loose bits behind a gap.
      const legs: SeatLeg[] = previous === null ? inOval : nestedLegs(inOval, previous, d)
      previous = legs
      if (legs.length === 0) break
      const full: SeatLeg =
        placement.kind === 'side'
          ? { kind: 'line', start: [-sideLength(placement.side, field) / 2, d], end: [sideLength(placement.side, field) / 2, d] }
          : { kind: 'arc', radius: d, from: 0, to: Math.PI / 2 }
      if (legs.length > 0) rows.push({ index, d, dBack, y: tier.baseHeight + rowRise(tier, index), legs, full })
    }
    if (rows.length > 0) sections.push({ placement, section, rows })
  }
  return { limit, tier, oldFront: lower.baseHeight, sections }
}

/** A stretch of a leg: x from..to on a straight side, θ from..to on a corner arc. */
export type LegSpan = [number, number]

/** The stretch a leg covers (x on a straight leg, θ on an arc), or null for a polyline. */
export function legSpan(leg: SeatLeg): LegSpan | null {
  if (leg.kind === 'line') return [leg.start[0], leg.end[0]]
  if (leg.kind === 'arc') return [leg.from, leg.to]
  return null
}

/** `span` minus every span in `cover`. */
export function uncovered(span: LegSpan, cover: readonly LegSpan[]): LegSpan[] {
  let pieces: LegSpan[] = [span]
  for (const [a, b] of cover) {
    pieces = pieces.flatMap(([from, to]) => {
      const out: LegSpan[] = []
      if (a > from) out.push([from, Math.min(to, a)])
      if (b < to) out.push([Math.max(from, b), to])
      return out.filter(([x, y]) => y - x > 1e-9)
    })
  }
  return pieces
}

/**
 * The gaps of the rows of a new-ring section: the tunnel (rowGaps.ts) and, in every row, the stretches
 * of the whole row the oval cuts off (no concrete there, so no seats). Used by the capacity, the seats
 * and the aisle stairs alike.
 */
export function frontRingRowGaps(section: FrontRingSection, tier: Tier): RowGap[] {
  const gaps: RowGap[] = sectionRowGaps(tier, section.placement)
  for (const row of section.rows) {
    const whole = legSpan(row.full)
    if (!whole) continue
    const from = tier.setback + row.index * tier.rowDepth
    const to = from + tier.rowDepth
    const kept = row.legs.map(legSpan).filter((span): span is LegSpan => span !== null)
    for (const [a, b] of uncovered(whole, kept)) {
      gaps.push(row.full.kind === 'arc' ? { from, to, angle: [a, b] } : { from, to, x: [a, b] })
    }
  }
  return gaps
}

/**
 * The seats of one section of the new ring as a plan (sectionPlan.ts): the WHOLE row at d (the gaps
 * take the stretches the oval cuts off). Rows are looked up by number, so the capacity, the seats and
 * the stairs use exactly the same pieces.
 */
export function frontRingSeatPlan(section: FrontRingSection, tier: Pick<Tier, 'setback' | 'rowDepth'>): Pick<SectionPlan, 'seatLegs'> {
  const byIndex = new Map(section.rows.map((row) => [row.index, [row.full]]))
  return { seatLegs: (d) => byIndex.get(Math.round((d - tier.setback) / tier.rowDepth - 0.5)) ?? [] }
}

/**
 * How the seats of a new-ring section are counted: the old section's sector type and seat model and
 * color, but no tribune (the "tribuna de honra" stays in the old tier).
 */
export function frontRingSeating(section: FrontRingSection): Section {
  const { tribune: _tribune, override: _override, boxWall: _wall, ...rest } = section.section
  return { ...rest, id: `${section.section.id}-front`, placement: section.placement }
}

/** Whether the first old rows see the field line over the new ring, at one section. */
export interface OldFrontSight {
  placement: SectionPlacement
  /** Worst C value (mm) of the first old row over the heads of the new rows. */
  cValue: number
  /** Height the first old row would need (above the grass) for a C value of `minC` there. */
  neededBase: number
}

/** World point of a ray that starts on the field line (local frame of a section) and goes straight out. */
type Ray = (t: number) => [number, number]

/** Distance t along the ray where it meets the superellipse |x/a|^n + |z/b|^n = 1 (bisection). */
function rayHit(ray: Ray, a: number, b: number, n: number): number {
  let low = 0
  let high = 1000
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2
    const [x, z] = ray(middle)
    if ((Math.abs(x) / a) ** n + (Math.abs(z) / b) ** n < 1) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/** Samples along each leg: local start point on the field line and the direction straight out. */
function legRays(leg: SeatLeg, transform: ReturnType<typeof sectionTransform>, samples = 8): Ray[] {
  const toWorld = (x: number, z: number): [number, number] => {
    const [wx, , wz] = applyTransform(transform, [x, 0, z])
    return [wx, wz]
  }
  const rays: Ray[] = []
  for (let k = 0; k <= samples; k++) {
    const f = k / samples
    if (leg.kind === 'line') {
      const x = leg.start[0] + (leg.end[0] - leg.start[0]) * f
      rays.push((t) => toWorld(x, t))
    } else if (leg.kind === 'arc') {
      const theta = leg.from + (leg.to - leg.from) * f
      rays.push((t) => toWorld(t * Math.sin(theta), t * Math.cos(theta)))
    }
  }
  return rays
}

/**
 * Whether the first row of the old oval still sees the field line over the heads of the new rows
 * (phase 35). For points along every new row: the old eye (first old row, SEATED_EYE_HEIGHT above its
 * step) is where the line straight out from the field meets the old first row; the sightline from it to
 * the field line must pass `minC` mm (the C value, REFERENCIAS.md §1) above the head of the new row (an
 * eye, SEATED_EYE_HEIGHT above its step). One result per section, with the worst point.
 */
export function oldFrontSight(spec: StadiumSpec, ring: FrontRing, minC: number): OldFrontSight[] {
  const layout: PlanLayout = resolvePlanLayout(spec)
  const lower: ResolvedTier | undefined = resolveTiers(spec.tiers).find((tier) => tier.level === 0)
  if (!lower) return []
  const d0 = lower.setback + 0.5 * lower.rowDepth
  const a0 = spec.field.length / 2 + d0 + layout.oval.x
  const b0 = spec.field.width / 2 + d0 + layout.oval.z
  const eye = ring.oldFront + SEATED_EYE_HEIGHT
  return ring.sections.map((section) => {
    const transform = sectionTransform(section.placement, spec.field)
    let cValue = Number.POSITIVE_INFINITY
    let needed = 0
    for (const row of section.rows) {
      const head = row.y + SEATED_EYE_HEIGHT
      for (const leg of row.legs) {
        for (const ray of legRays(leg, transform)) {
          const far = rayHit(ray, a0, b0, layout.exponent)
          cValue = Math.min(cValue, ((eye * row.d) / far - head) * 1000)
          needed = Math.max(needed, ((head + minC / 1000) * far) / row.d - SEATED_EYE_HEIGHT)
        }
      }
    }
    return { placement: section.placement, cValue, neededBase: needed }
  })
}

/** Distance from a world point to the field rectangle, the nearest point of it and the section in front of which the point is. */
export function fieldFoot(field: Pick<StadiumSpec['field'], 'length' | 'width'>, x: number, z: number): { distance: number; fx: number; fz: number; key: PlacementKey } {
  const hx = field.length / 2
  const hz = field.width / 2
  const ex = Math.abs(x) - hx
  const ez = Math.abs(z) - hz
  if (ex > 0 && ez > 0) {
    const key: PlacementKey = x > 0 ? (z > 0 ? 'ne' : 'nw') : z > 0 ? 'se' : 'sw'
    return { distance: Math.hypot(ex, ez), fx: Math.sign(x) * hx, fz: Math.sign(z) * hz, key }
  }
  if (ex > 0) return { distance: ex, fx: Math.sign(x) * hx, fz: z, key: x > 0 ? 'north' : 'south' }
  return { distance: Math.max(0, ez), fx: x, fz: Math.sign(z) * hz, key: z > 0 ? 'east' : 'west' }
}

/**
 * C value (mm) of an eye at world (x, z), `eye` meters above the grass, over the new ring: how far above
 * the head (SEATED_EYE_HEIGHT above the step) of the last new row in front of it its sightline to the
 * field line passes. "In front of" = along the line straight out from the nearest point of the field.
 * Infinity when there is no new row in front (used for the old rows in the view map, phase 35 step 3).
 */
export function cOverFrontRing(ring: FrontRing, field: Pick<StadiumSpec['field'], 'length' | 'width'>, x: number, z: number, eye: number): number {
  const foot = fieldFoot(field, x, z)
  if (foot.distance <= 1e-9) return Number.POSITIVE_INFINITY
  if (!ring.sections.some((s) => (s.placement.kind === 'side' ? s.placement.side : s.placement.corner) === foot.key)) return Number.POSITIVE_INFINITY
  const ux = (x - foot.fx) / foot.distance
  const uz = (z - foot.fz) / foot.distance
  const { tier } = ring
  let last = -1
  for (let row = 0; row < tier.rows; row++) {
    const back = tier.setback + (row + 1) * tier.rowDepth
    if (back >= foot.distance || !inside(ring.limit, foot.fx + ux * back, foot.fz + uz * back)) break
    last = row
  }
  if (last < 0) return Number.POSITIVE_INFINITY
  const headAt = tier.setback + (last + 0.5) * tier.rowDepth
  const head = tier.baseHeight + rowRise(tier, last) + SEATED_EYE_HEIGHT
  return ((eye * headAt) / foot.distance - head) * 1000
}

/**
 * Outline (world [x, z]) of the paved floor where the track was (phase 35, step 4): the front of the old
 * oval (the walkway limit plus FRONT_RING_GAP). The field and its runoff strip are cut out of it by the scene.
 */
export function frontRingFloorOutline(ring: Pick<FrontRing, 'limit'>, samples = 128): [number, number][] {
  const a = ring.limit.a + FRONT_RING_GAP
  const b = ring.limit.b + FRONT_RING_GAP
  const n = ring.limit.n
  const points: [number, number][] = []
  for (let k = 0; k < samples; k++) {
    const t = (2 * Math.PI * k) / samples
    const c = Math.cos(t)
    const s = Math.sin(t)
    points.push([a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n)])
  }
  return points
}

/** What is around the field of an oval (phase 35 panel): the athletics track, nothing, or the new lower ring. */
export type TrackMode = 'track' | 'none' | 'ring'

export function trackMode(spec: Pick<StadiumSpec, 'layout'>): TrackMode {
  if (spec.layout.frontRing) return 'ring'
  return spec.layout.track.enabled ? 'track' : 'none'
}
