// Transition corners (phase 26, step 2): a corner between two sides with different measures.
// Pure functions: no React, no three.js.
//
// The corner is a RAMP from one side to the other. Along the corner path (point i, weight w from
// 0 at the first side to 1 at the second, eased at both ends so the corner leaves each side
// without a kink) every measure is a mix of the two sides:
//   setback(w), rows(w) (not a whole number: the extra rows of the bigger side get thinner and
//   end against a sloping back wall), the height of every row, where the overhang starts and the
//   box band. At w = 0 the corner is exactly the first side; at w = 1 exactly the second, so it
//   joins both without a gap.
//
// The corner keeps a "canonical" tier (resolveTiers: the first side's tier with rows = the bigger
// count and `transition`). Capacity and seats ask the plan for the row at the canonical distance
// setback + (k + 0.5) × rowDepth; transitionPlan answers with the real row k of the ramp.

import { type PlanPath, type PlanPoint } from './meshBuilder'
import type { SectionPlan } from './sectionPlan'
import type { Corner, Side } from './spec'
import type { StandColumn, StepTier } from './standGeometry'
import { OVERHANG_THICKNESS, rowRise, type RakeTier } from './tierLayout'

/** The two sides a corner path goes between, in path order (see standGeometry cornerTransform). */
export const CORNER_SIDES: Record<Corner, readonly [Side, Side]> = {
  ne: ['east', 'north'],
  nw: ['north', 'west'],
  sw: ['west', 'south'],
  se: ['south', 'east'],
}

/** At least this many pieces along a transition corner, so the ramp is smooth (an "L" has only 2). */
export const TRANSITION_SEGMENTS = 24
/**
 * Distance from the field line where the share of the corner length is measured, for the weights.
 * The same for every tier, so ramps stacked in one corner mix their sides at the same rate and stay
 * on each other (on an oval the share changes a little with the distance). Not a real-world measure
 * (nothing in REFERENCIAS.md): any distance inside the stands works; 30 m is about the middle of a
 * big stadium.
 */
export const WEIGHT_REFERENCE_D = 30
/** Distances between two samples of the path when reading a point at any distance (see pathSampler). */
const SAMPLE_STEP = 1

/** A side's tier, as the corner needs it. */
export type TransitionSide = StepTier & RakeTier

export interface CornerTransition {
  from: TransitionSide
  to: TransitionSide
}

/** The measures of the ramp at one point of the corner path. */
export interface TransitionSlice {
  setback: number
  /** Rows at this point (not a whole number between two sides with different counts). */
  rows: number
  /** Height of the floor of each row (as many as the canonical tier has rows). */
  tops: number[]
  /** Rows in front of it hang (overhang); at or before setback, nothing hangs. */
  supportFrom: number
  band?: { from: number; to: number; ceiling: number }
}

/** Eased weight: 0 and 1 at the ends, with no slope there (the ramp leaves each side smoothly). */
function ease(s: number): number {
  return s * s * (3 - 2 * s)
}

function lerp(a: number, b: number, w: number): number {
  return a + (b - a) * w
}

/** The path with every piece split, so it has at least `minSegments` pieces (same split at every d). */
export function densePath(path: PlanPath, minSegments = TRANSITION_SEGMENTS): PlanPath {
  return (d) => {
    const points = path(d)
    const pieces = points.length - 1
    if (pieces < 1 || pieces >= minSegments) return points
    const split = Math.ceil(minSegments / pieces)
    const out: PlanPoint[] = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1]
      const [bx, bz] = points[i]
      for (let k = 1; k <= split; k++) out.push([ax + ((bx - ax) * k) / split, az + ((bz - az) * k) / split])
    }
    return out
  }
}

/**
 * Point i of the path at any distance d, from samples every SAMPLE_STEP meters between dMin and dMax
 * (the path is recomputed only at the samples; outside them it goes on in a straight line). Exact for arcs and "L" corners (straight in d); within
 * millimeters for the oval.
 */
export function pathSampler(path: PlanPath, dMin: number, dMax: number): (d: number, i: number) => PlanPoint {
  const start = Math.floor(dMin / SAMPLE_STEP) * SAMPLE_STEP
  const count = Math.max(1, Math.ceil((dMax - start) / SAMPLE_STEP))
  const samples = Array.from({ length: count + 1 }, (_, k) => path(start + k * SAMPLE_STEP))
  return (d, i) => {
    // Outside the samples, the first or last piece goes on in a straight line (roof edges, walls).
    const at = (d - start) / SAMPLE_STEP
    const k = Math.min(count - 1, Math.max(0, Math.floor(at)))
    const t = at - k
    const a = samples[k][i]
    const b = samples[k + 1][i]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
}

/** Weight (0..1) of every point of the path: eased share of its length, measured at `referenceD`. */
export function transitionWeights(path: PlanPath, referenceD: number): number[] {
  const points = path(referenceD)
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  }
  const total = lengths[lengths.length - 1]
  return lengths.map((l, i) => (total > 0 ? ease(l / total) : i / Math.max(1, points.length - 1)))
}

/** Height of the floor of rows 0..count-1; rows past the tier's last keep its last step height. */
function rowTops(tier: TransitionSide, count: number): number[] {
  const tops: number[] = []
  for (let k = 0; k < count; k++) {
    if (k < tier.rows) {
      tops.push(tier.baseHeight + rowRise(tier, k))
      continue
    }
    const last = tier.rows - 1
    const riser = last > 0 ? rowRise(tier, last) - rowRise(tier, last - 1) : tier.riserHeight
    tops.push(tier.baseHeight + rowRise(tier, last) + riser * (k - last))
  }
  return tops
}

/** Number of rows of the corner's canonical tier: the bigger side. */
export function transitionRows(transition: CornerTransition): number {
  return Math.max(transition.from.rows, transition.to.rows)
}

/** The ramp measures at every weight. */
export function transitionSlices(transition: CornerTransition, weights: readonly number[]): TransitionSlice[] {
  const { from, to } = transition
  const count = transitionRows(transition)
  const topsFrom = rowTops(from, count)
  const topsTo = rowTops(to, count)
  const back = (tier: TransitionSide) => tier.setback + tier.rows * tier.rowDepth
  // A side without boxes gets an empty band at its back edge, so the other side's band closes there.
  const bandOf = (tier: TransitionSide, other: TransitionSide) => {
    if (tier.boxBand) return tier.boxBand
    if (!other.boxBand) return undefined
    return { from: back(tier), to: back(tier), ceiling: other.boxBand.ceiling }
  }
  const bandFrom = bandOf(from, to)
  const bandTo = bandOf(to, from)
  return weights.map((w) => ({
    setback: lerp(from.setback, to.setback, w),
    rows: lerp(from.rows, to.rows, w),
    tops: topsFrom.map((top, k) => lerp(top, topsTo[k], w)),
    supportFrom: lerp(from.supportFrom ?? from.setback, to.supportFrom ?? to.setback, w),
    ...(bandFrom && bandTo
      ? {
          band: {
            from: lerp(bandFrom.from, bandTo.from, w),
            to: lerp(bandFrom.to, bandTo.to, w),
            ceiling: lerp(bandFrom.ceiling, bandTo.ceiling, w),
          },
        }
      : {}),
  }))
}

/** Pieces each row is cut into: always the same count, so every point of the path has the same columns. */
export const PIECES_PER_ROW = 4

/**
 * The columns of the ramp at one point (see standGeometry StandColumn): every row cut in
 * PIECES_PER_ROW pieces (at the overhang start and the box band edges; unused cuts give
 * pieces of zero width). Rows past `slice.rows` get thinner and end at the back edge.
 */
export function sliceColumns(slice: TransitionSlice, rowDepth: number): StandColumn[] {
  const columns: StandColumn[] = []
  const count = slice.tops.length
  const whole = Math.max(0, Math.ceil(slice.rows) - 1)
  for (let k = 0; k < count; k++) {
    const dStart = slice.setback + Math.min(k, slice.rows) * rowDepth
    const dEnd = slice.setback + Math.min(k + 1, slice.rows) * rowDepth
    // A row that is gone here keeps the height of the last row that is still there.
    const top = slice.tops[Math.min(k, whole)]
    const cuts = [slice.supportFrom, slice.band?.from ?? dEnd, slice.band?.to ?? dEnd]
      .map((c) => Math.min(dEnd, Math.max(dStart, c)))
      .sort((a, b) => a - b)
    const edges = [dStart, ...cuts, dEnd]
    for (let p = 0; p < PIECES_PER_ROW; p++) {
      const a = edges[p]
      const b = edges[p + 1]
      const middle = (a + b) / 2
      let bottom = middle < slice.supportFrom ? Math.max(0, top - OVERHANG_THICKNESS) : 0
      if (slice.band && middle >= slice.band.from && middle <= slice.band.to && slice.band.to > slice.band.from) {
        bottom = Math.max(bottom, Math.min(top, slice.band.ceiling))
      }
      columns.push({ dStart: a, dEnd: b, top, bottom })
    }
  }
  return columns
}

/** Everything a transition corner needs, computed once from its path. */
export interface TransitionFrame {
  weights: number[]
  slices: TransitionSlice[]
  /** Point i of the (dense) path at distance d. */
  point: (d: number, i: number) => PlanPoint
}

/** The frame of a transition corner whose plan path is `path`. */
export function transitionFrame(transition: CornerTransition, path: PlanPath): TransitionFrame {
  const dense = densePath(path)
  const { from, to } = transition
  const dMin = Math.min(from.setback, to.setback)
  const dMax = Math.max(from.setback + from.rows * from.rowDepth, to.setback + to.rows * to.rowDepth)
  const weights = transitionWeights(dense, WEIGHT_REFERENCE_D)
  return { weights, slices: transitionSlices(transition, weights), point: pathSampler(dense, dMin, dMax + SAMPLE_STEP) }
}

/**
 * The canonical distance d at point i of the ramp: the canonical front row goes to the ramp's front,
 * the canonical back edge to the ramp's back edge, in between in proportion; in front and behind,
 * the same distance from that edge (a wall 2 m behind the stand stays 2 m behind it).
 */
export function warpDistance(slice: TransitionSlice, canonical: Pick<StepTier, 'setback' | 'rowDepth' | 'rows'>, rowDepth: number, d: number): number {
  const front = canonical.setback
  const back = canonical.setback + canonical.rows * canonical.rowDepth
  const rampBack = slice.setback + slice.rows * rowDepth
  if (d <= front) return d + (slice.setback - front)
  if (d >= back) return d + (rampBack - back)
  return slice.setback + ((d - front) * (rampBack - slice.setback)) / (back - front)
}

/** The path of a transition corner at canonical distances (see warpDistance). */
export function warpedPath(frame: TransitionFrame, canonical: Pick<StepTier, 'setback' | 'rowDepth' | 'rows'>): PlanPath {
  return (d) => frame.slices.map((slice, i) => frame.point(warpDistance(slice, canonical, canonical.rowDepth, d), i))
}

/**
 * The plan of a transition corner (see the header).
 * path(d): the canonical distance d moved onto the ramp at every point (warpedPath), so the parts
 * around the stand (facade, stairs, boxes, LED strips) follow it with the canonical tier's numbers.
 * seatLegs(d): row k of the ramp, k from the canonical distance d. Each row is a polyline with the
 * height of its floor at every point, only where the row is there in full depth.
 */
export function transitionPlan(
  transition: CornerTransition,
  canonical: Pick<StepTier, 'setback' | 'rowDepth' | 'rows'>,
  path: PlanPath,
): SectionPlan {
  const frame = transitionFrame(transition, path)
  const { slices, point } = frame
  return {
    path: warpedPath(frame, canonical),
    seatLegs: (d) => {
      const k = Math.round((d - canonical.setback) / canonical.rowDepth - 0.5)
      if (k < 0 || k >= (slices[0]?.tops.length ?? 0)) return []
      const at = (i: number) => {
        const s = slices[i]
        const [x, z] = point(s.setback + (k + 0.5) * canonical.rowDepth, i)
        return { x, z, y: s.tops[k] }
      }
      // The row is there where the slice has at least k + 1 rows; rows only grow or shrink along the corner.
      const has = (i: number) => slices[i].rows >= k + 1 - 1e-9
      const points: PlanPoint[] = []
      const heights: number[] = []
      for (let i = 0; i < slices.length; i++) {
        const prev = i > 0 && has(i - 1)
        if (has(i)) {
          if (i > 0 && !prev) pushCrossing(i - 1, i)
          const p = at(i)
          points.push([p.x, p.z])
          heights.push(p.y)
        } else if (prev) {
          pushCrossing(i - 1, i)
        }
      }
      return points.length >= 2 ? [{ kind: 'polyline', points, heights }] : []

      /** Adds the point between i and j where the row starts or ends (rows = k + 1). */
      function pushCrossing(i: number, j: number) {
        const ri = slices[i].rows
        const rj = slices[j].rows
        const t = Math.abs(rj - ri) < 1e-12 ? 0 : (k + 1 - ri) / (rj - ri)
        const a = at(i)
        const b = at(j)
        points.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t])
        heights.push(a.y + (b.y - a.y) * t)
      }
    },
  }
}
