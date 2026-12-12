// Free plan (phase 28, step 1): the stands follow a closed curve through control points the user
// moves. Pure functions: no React, no three.js.
//
// The BASE CURVE plays the part of the field line of the other shapes: a row at distance d from it
// is the base curve moved d meters outward (along its normal), so every tier keeps its setback,
// rows and depth as before. The curve is a closed centripetal Catmull-Rom spline through
// FREE_POINT_COUNT points (centripetal: it never loops between close points), in world meters,
// ordered by growing polar angle atan2(z, x), starting near +x (the north end).
//
// The sections keep their names. Going round by growing angle:
//   north end (around +x) -> ne corner -> east side (+z) -> se corner -> south end (-x) -> sw corner
//   -> west side (-z) -> nw corner -> back to the north end.
// A side is the stretch IN FRONT of the field (east/west: |x| <= length/2; north/south: |z| <= width/2),
// a corner the stretch beyond both lines. The boundaries are found once on the base curve, so the
// pieces of the sections meet exactly at every distance.
//
// Limits (feasibility blocks, see freePlanIssues): the curve may not enter the field, must go round
// the field once (its angle always grows), and where it bends inward its radius must be more than
// the depth of the stadium (otherwise the back rows would cross each other).

import type { PlanPath, PlanPoint } from './meshBuilder'
import type { Corner, SectionPlacement, Side, StadiumSpec } from './spec'
import { sectionTransform } from './standGeometry'

/** Control points of a free plan. */
export const FREE_POINT_COUNT = 12
/** Points of the base curve sampled per spline piece (for the checks and the boundaries). */
const SAMPLES_PER_PIECE = 48
/** Straight slices of each section's path. */
export const FREE_SIDE_SEGMENTS = 40
export const FREE_CORNER_SEGMENTS = 24

/** A point of the base curve and its outward normal (unit), world frame. */
interface CurveSample {
  p: PlanPoint
  n: PlanPoint
}

/** A free plan ready to use: the sampled base curve and each section's own samples. */
export interface FreeCurve {
  /** The base curve sampled all round (closed: the last sample is not the first again). */
  samples: CurveSample[]
  /** Each section's samples, in the order its path goes (growing angle reversed, like the oval). */
  sections: Record<Side | Corner, CurveSample[]>
}

type Points = readonly (readonly [number, number])[]

/**
 * The starting points lie on a superellipse |x/A|^n + |z/B|^n = 1 with this exponent, just big enough
 * for the field corners to be inside it (plus FREE_START_MARGIN). Points taken from a smooth convex
 * shape keep the curve convex; points on the field lines with a corner point make it wave (measured:
 * 7 to 9° inward bends, enough to fold the back rows). With n = 5 the curve is 7.2 m out of the
 * touchline at the middle (105 × 68 field) and any inward wave has a radius of 339 m or more.
 * Not from REFERENCIAS.md: geometry, not a rule.
 */
export const FREE_START_EXPONENT = 5
/** Room between the field corners and the starting curve (meters). */
export const FREE_START_MARGIN = 1

/** The starting points: 12 points at equal angles on a superellipse round the field (see FREE_START_EXPONENT). */
export function defaultFreePoints(field: Pick<StadiumSpec['field'], 'length' | 'width'>): [number, number][] {
  const a = field.length / 2
  const b = field.width / 2
  const n = FREE_START_EXPONENT
  // The same room k on both axes, the smallest with the field corner inside (bisection).
  let low = 0
  let high = a + b
  for (let i = 0; i < 60; i++) {
    const k = (low + high) / 2
    if ((a / (a + k)) ** n + (b / (b + k)) ** n > 1) low = k
    else high = k
  }
  const k = high + FREE_START_MARGIN
  const points: [number, number][] = []
  for (let i = 0; i < FREE_POINT_COUNT; i++) {
    const t = (2 * Math.PI * i) / FREE_POINT_COUNT
    const c = Math.cos(t)
    const s = Math.sin(t)
    points.push([(a + k) * Math.sign(c) * Math.abs(c) ** (2 / n), (b + k) * Math.sign(s) * Math.abs(s) ** (2 / n)])
  }
  return points
}

/** Centripetal Catmull-Rom (alpha 0.5), Barry-Goldman form: the point at t in [0, 1] between p1 and p2. */
function catmullRom(p0: PlanPoint, p1: PlanPoint, p2: PlanPoint, p3: PlanPoint, t: number): PlanPoint {
  const knot = (a: PlanPoint, b: PlanPoint) => Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])))
  const t0 = 0
  const t1 = t0 + knot(p0, p1)
  const t2 = t1 + knot(p1, p2)
  const t3 = t2 + knot(p2, p3)
  const u = t1 + (t2 - t1) * t
  const mix = (a: PlanPoint, b: PlanPoint, ta: number, tb: number): PlanPoint => {
    const wa = (tb - u) / (tb - ta)
    const wb = (u - ta) / (tb - ta)
    return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb]
  }
  const a1 = mix(p0, p1, t0, t1)
  const a2 = mix(p1, p2, t1, t2)
  const a3 = mix(p2, p3, t2, t3)
  const b1 = mix(a1, a2, t0, t2)
  const b2 = mix(a2, a3, t1, t3)
  return mix(b1, b2, t1, t2)
}

/** The base curve at parameter u (0 .. points: piece i is from point i to point i + 1). */
function curveAt(points: Points, u: number): PlanPoint {
  const count = points.length
  const wrapped = ((u % count) + count) % count
  const i = Math.floor(wrapped)
  const at = (k: number) => points[(k + count) % count] as PlanPoint
  return catmullRom(at(i - 1), at(i), at(i + 1), at(i + 2), wrapped - i)
}

/** Point and outward normal at u (the curve goes by growing angle, so outward is the tangent turned right). */
function sampleAt(points: Points, u: number): CurveSample {
  const p = curveAt(points, u)
  const h = 1e-4
  const a = curveAt(points, u - h)
  const b = curveAt(points, u + h)
  const tx = b[0] - a[0]
  const tz = b[1] - a[1]
  const size = Math.hypot(tx, tz) || 1
  return { p, n: [tz / size, -tx / size] }
}

/** Polar angle of a point, from 0 to 2π. */
function angleOf(p: PlanPoint): number {
  const a = Math.atan2(p[1], p[0])
  return a < 0 ? a + 2 * Math.PI : a
}

/**
 * The u (0 .. points) of the first place after \`from\` (going round) where \`test\` becomes true,
 * refined by bisection; the start when it never does.
 */
function firstWhere(points: Points, from: number, test: (p: PlanPoint) => boolean): number {
  const count = points.length
  const step = 1 / SAMPLES_PER_PIECE
  let previous = from
  for (let k = 1; k <= count * SAMPLES_PER_PIECE; k++) {
    const u = from + k * step
    if (test(curveAt(points, u))) {
      let low = previous
      let high = u
      for (let i = 0; i < 30; i++) {
        const middle = (low + high) / 2
        if (test(curveAt(points, middle))) high = middle
        else low = middle
      }
      return high
    }
    previous = u
  }
  return from
}

/** Samples from u0 to u1 (u1 > u0), in \`segments\` equal steps, then reversed (paths go by falling angle). */
function stretch(points: Points, u0: number, u1: number, segments: number): CurveSample[] {
  const out: CurveSample[] = []
  for (let k = 0; k <= segments; k++) out.push(sampleAt(points, u0 + ((u1 - u0) * k) / segments))
  return out.reverse()
}

/** Only the sampled base curve (enough for the checks; no section boundaries): cheap, for dragging. */
export function freeSamples(points: Points): Pick<FreeCurve, 'samples'> {
  const samples: CurveSample[] = []
  for (let k = 0; k < points.length * SAMPLES_PER_PIECE; k++) samples.push(sampleAt(points, k / SAMPLES_PER_PIECE))
  return { samples }
}

/** A free plan from its control points (world meters) and the field. */
export function freeCurve(points: Points, field: Pick<StadiumSpec['field'], 'length' | 'width'>): FreeCurve {
  const count = points.length
  const { samples } = freeSamples(points)
  const a = field.length / 2
  const b = field.width / 2
  // Start on the north end, where the curve crosses the +x axis (angle 0): the first u, going round,
  // where the angle wraps from near 2π to near 0.
  let start = 0
  for (let k = 0; k < samples.length; k++) {
    const here = angleOf(samples[k].p)
    const next = angleOf(samples[(k + 1) % samples.length].p)
    if (here > Math.PI && next < Math.PI) {
      start = (k + 1) / SAMPLES_PER_PIECE
      break
    }
  }
  // The eight boundaries, going round by growing angle (u may pass \`count\`: curveAt wraps).
  const endNE = firstWhere(points, start, (p) => p[1] >= b)
  const sideNE = Math.max(endNE, firstWhere(points, endNE, (p) => p[0] <= a))
  const sideSE = firstWhere(points, sideNE, (p) => p[0] <= -a)
  const endSE = Math.max(sideSE, firstWhere(points, sideSE, (p) => p[1] <= b))
  const endSW = firstWhere(points, endSE, (p) => p[1] <= -b)
  const sideSW = Math.max(endSW, firstWhere(points, endSW, (p) => p[0] >= -a))
  const sideNW = firstWhere(points, sideSW, (p) => p[0] >= a)
  const endNW = Math.max(sideNW, firstWhere(points, sideNW, (p) => p[1] >= -b))
  const back = start + count
  const sections = {
    north: stretch(points, endNW, back + (endNE - start), FREE_SIDE_SEGMENTS),
    ne: stretch(points, endNE, sideNE, FREE_CORNER_SEGMENTS),
    east: stretch(points, sideNE, sideSE, FREE_SIDE_SEGMENTS),
    se: stretch(points, sideSE, endSE, FREE_CORNER_SEGMENTS),
    south: stretch(points, endSE, endSW, FREE_SIDE_SEGMENTS),
    sw: stretch(points, endSW, sideSW, FREE_CORNER_SEGMENTS),
    west: stretch(points, sideSW, sideNW, FREE_SIDE_SEGMENTS),
    nw: stretch(points, sideNW, endNW, FREE_CORNER_SEGMENTS),
  }
  return { samples, sections }
}

/** The plan path of one section of a free plan: its samples moved d outward, in the section's local frame. */
export function freeSectionPath(curve: FreeCurve, placement: SectionPlacement, field: StadiumSpec['field']): PlanPath {
  const key = placement.kind === 'side' ? placement.side : placement.corner
  const samples = curve.sections[key]
  const transform = sectionTransform(placement, field)
  const cos = Math.cos(transform.rotationY)
  const sin = Math.sin(transform.rotationY)
  return (d) =>
    samples.map(({ p, n }) => {
      // World point -> section local frame (undo the move, then the turn; see applyTransform).
      const x = p[0] + n[0] * d - transform.position[0]
      const z = p[1] + n[1] * d - transform.position[2]
      return [x * cos - z * sin, x * sin + z * cos]
    })
}

/** Smallest radius where the base curve bends INWARD (Infinity when it never does), and where. */
export function freeInwardBend(curve: Pick<FreeCurve, 'samples'>): { radius: number; at: PlanPoint } {
  const s = curve.samples
  let radius = Number.POSITIVE_INFINITY
  let at: PlanPoint = s[0]?.p ?? [0, 0]
  for (let i = 0; i < s.length; i++) {
    const a = s[(i - 1 + s.length) % s.length].p
    const p = s[i].p
    const c = s[(i + 1) % s.length].p
    // Signed turn of the curve here: positive = bending toward the inside (a convex curve, by growing angle).
    const cross = (p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])
    if (cross >= -1e-12) continue
    // Radius of the circle through the three samples.
    const ab = Math.hypot(p[0] - a[0], p[1] - a[1])
    const bc = Math.hypot(c[0] - p[0], c[1] - p[1])
    const ca = Math.hypot(a[0] - c[0], a[1] - c[1])
    const r = (ab * bc * ca) / (2 * Math.abs(cross))
    if (r < radius) {
      radius = r
      at = p
    }
  }
  return { radius, at }
}

/** Whether the base curve enters the field (any sample strictly inside it). */
export function freeEntersField(curve: Pick<FreeCurve, 'samples'>, field: Pick<StadiumSpec['field'], 'length' | 'width'>): PlanPoint | null {
  const a = field.length / 2 - 0.01
  const b = field.width / 2 - 0.01
  return curve.samples.find(({ p }) => Math.abs(p[0]) < a && Math.abs(p[1]) < b)?.p ?? null
}

/** Whether the base curve goes round once by growing angle (never back). */
export function freeGoesRound(curve: Pick<FreeCurve, 'samples'>): boolean {
  const s = curve.samples
  let turned = 0
  for (let i = 0; i < s.length; i++) {
    let step = angleOf(s[(i + 1) % s.length].p) - angleOf(s[i].p)
    if (step < -Math.PI) step += 2 * Math.PI
    if (step > Math.PI) step -= 2 * Math.PI
    if (step <= 0) return false
    turned += step
  }
  return Math.abs(turned - 2 * Math.PI) < 1e-6
}

/**
 * Phase 28, step 2: where a pointer ray (origin, direction; world) meets the ground (y = 0), as
 * [x, z]; null when the ray never goes down to it.
 */
export function groundPoint(origin: readonly [number, number, number], direction: readonly [number, number, number]): PlanPoint | null {
  if (direction[1] >= -1e-9) return null
  const t = -origin[1] / direction[1]
  if (t < 0) return null
  return [origin[0] + direction[0] * t, origin[2] + direction[2] * t]
}

/** A control point kept within the reach of the schema (FREE_PLAN_REACH meters from the center, each axis). */
export function clampFreePoint(point: readonly [number, number], reach: number): [number, number] {
  return [Math.max(-reach, Math.min(reach, point[0])), Math.max(-reach, Math.min(reach, point[1]))]
}

/**
 * Symmetry of a free plan (phase 28, step 3), for dragging: 'sides' = the touchline sides mirror each
 * other (east <-> west, z -> -z), 'ends' = the ends mirror each other (north <-> south, x -> -x),
 * 'both' = all four quarters. Without one, each point moves alone.
 */
export type FreeMirror = 'sides' | 'ends' | 'both'

/** Angle of the slot of point i (the points start at equal angles; their order never changes). */
function slotAngle(i: number, count: number): number {
  return (2 * Math.PI * i) / count
}

/** The points that mirror point i (not i itself). */
export function mirrorPartners(i: number, mirror: FreeMirror | undefined, count = FREE_POINT_COUNT): number[] {
  if (!mirror) return []
  const sides = (j: number) => (count - j) % count
  const ends = (j: number) => (count / 2 - j + count) % count
  const partners = mirror === 'sides' ? [sides(i)] : mirror === 'ends' ? [ends(i)] : [sides(i), ends(i), ends(sides(i))]
  return [...new Set(partners)].filter((j) => j !== i)
}

/**
 * The points after point \`index\` moves to \`at\`, with its mirror points following. With a symmetry, the
 * half (or quarter) of the moved point rules: every point of it is mirrored onto its partners, so a
 * crooked curve becomes symmetric at the first drag. Points on a mirror axis stay on it.
 */
export function moveFreePoints(points: readonly (readonly [number, number])[], index: number, at: readonly [number, number], mirror?: FreeMirror): [number, number][] {
  const count = points.length
  const result = points.map(([x, z]) => [x, z] as [number, number])
  const onSidesAxis = (j: number) => Math.abs(Math.sin(slotAngle(j, count))) < 1e-9
  const onEndsAxis = (j: number) => Math.abs(Math.cos(slotAngle(j, count))) < 1e-9
  const keepOnAxis = (j: number, p: [number, number]): [number, number] => [
    (mirror === 'ends' || mirror === 'both') && onEndsAxis(j) ? 0 : p[0],
    (mirror === 'sides' || mirror === 'both') && onSidesAxis(j) ? 0 : p[1],
  ]
  result[index] = keepOnAxis(index, [at[0], at[1]])
  if (!mirror) return result
  // The points of the moved point's half or quarter (by the side of each axis its slot is on).
  const sideOf = (j: number) => Math.sign(Math.round(Math.sin(slotAngle(j, count)) * 1e6))
  const endOf = (j: number) => Math.sign(Math.round(Math.cos(slotAngle(j, count)) * 1e6))
  const together = (a: number, b: number) => a === 0 || b === 0 || a === b
  const sameHalf = (j: number) =>
    (mirror === 'ends' || together(sideOf(j), sideOf(index))) && (mirror === 'sides' || together(endOf(j), endOf(index)))
  const source = result.map((_, j) => j).filter(sameHalf)
  // The moved point first, so it wins over a neighbor it mirrors onto.
  for (const j of [...source.filter((j) => j !== index), index]) {
    const [x, z] = result[j] = keepOnAxis(j, result[j])
    for (const q of mirrorPartners(j, mirror, count)) {
      const sides = (count - j) % count === q
      const ends = (count / 2 - j + count) % count === q
      result[q] = keepOnAxis(q, sides && !ends ? [x, -z] : ends && !sides ? [-x, z] : [-x, -z])
    }
  }
  return result
}

/**
 * What is wrong with a base curve (phase 28, steps 1 and 4), in order: it enters the field, it does not
 * go round once, or it bends inward more tightly than the stadium is deep (`depth`, meters: the back
 * rows would cross). The feasibility blocks and the drag limit both use it, so they always agree.
 */
export type FreePlanProblem =
  | { kind: 'field'; at: PlanPoint }
  | { kind: 'loop' }
  | { kind: 'bend'; at: PlanPoint; radius: number; depth: number }

export function freePlanProblems(curve: Pick<FreeCurve, 'samples'>, field: Pick<StadiumSpec['field'], 'length' | 'width'>, depth: number): FreePlanProblem[] {
  const problems: FreePlanProblem[] = []
  const inside = freeEntersField(curve, field)
  if (inside) problems.push({ kind: 'field', at: inside })
  if (!freeGoesRound(curve)) problems.push({ kind: 'loop' })
  const bend = freeInwardBend(curve)
  if (bend.radius < depth) problems.push({ kind: 'bend', at: bend.at, radius: bend.radius, depth })
  return problems
}

/** Why a drag stopped (step 4): a curve problem, the reach of the plan, or none. */
export type FreeLimit = FreePlanProblem['kind'] | 'reach' | 'already'

/** How close (meters) the drag limit gets to the real one. */
export const FREE_LIMIT_PRECISION = 0.05

/**
 * Phase 28, step 4: where point `index` may go when dragged from `from` toward `to` (its mirror points
 * following): `to` itself when the curve is fine there; otherwise the farthest place on the way from
 * `from` where it still is (bisection, within FREE_LIMIT_PRECISION), and why it stopped. When the curve
 * already had a problem at `from`, the drag is free (to let it be fixed) and the reason is 'already'.
 */
export function limitFreeMove(
  points: Points,
  index: number,
  from: readonly [number, number],
  to: readonly [number, number],
  mirror: FreeMirror | undefined,
  field: Pick<StadiumSpec['field'], 'length' | 'width'>,
  depth: number,
  reach: number,
): { at: [number, number]; reason: FreeLimit | null } {
  const target = clampFreePoint(to, reach)
  const reached = target[0] !== to[0] || target[1] !== to[1]
  const problemsAt = (at: readonly [number, number]) => freePlanProblems(freeSamples(moveFreePoints(points, index, at, mirror)), field, depth)
  if (problemsAt(target).length === 0) return { at: target, reason: reached ? 'reach' : null }
  if (problemsAt(from).length > 0) return { at: target, reason: 'already' }
  let good = 0
  let bad = 1
  const distance = Math.hypot(target[0] - from[0], target[1] - from[1])
  const at = (t: number): [number, number] => [from[0] + (target[0] - from[0]) * t, from[1] + (target[1] - from[1]) * t]
  while ((bad - good) * distance > FREE_LIMIT_PRECISION) {
    const middle = (good + bad) / 2
    if (problemsAt(at(middle)).length === 0) good = middle
    else bad = middle
  }
  return { at: at(good), reason: problemsAt(at(bad))[0]?.kind ?? null }
}
