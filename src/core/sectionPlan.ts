// The plan of each section (side or corner) seen from above, for every stadium shape.
// Pure functions: no React, no three.js.
//
// A plan answers two questions for a distance d from the field line:
//   - path(d):     the line the stand follows (steps, walls and roof are swept along it)
//   - seatLegs(d): the straight lines or arcs where the seats of a row at d go
// Steps, seats, capacity and roof all use the same plan, so the seats drawn
// always match the capacity, whatever the shape.
//
// Shapes (layout.shape, see docs/ARQUITETURA.md):
//   rounded     = sides straight, corners in a 90° arc (the original shape)
//   rectangular = sides straight, corners never built (always open)
//   square      = sides straight, corners closed at a right angle (an "L" around the field corner)
//   oval        = every row is one ellipse around the field (see ovalLayout.ts), cut into the
//                 same 8 sections at the lines x = ±length/2 and z = ±width/2, so sides and
//                 corners still join exactly and can still be turned on and off. Since phase 25
//                 the ellipse can be a superellipse (layout.ovalExponent, see superellipse.ts):
//                 n = 2 is the same ellipse as before, a bigger n gives squarer corners
//
// Ends (layout.ends, step 8): each end (north, south) can have its own style on top of the shape:
//   same   = follows the shape
//   closed = straight end stand, and its two corners are an "L" closed at a right angle that joins
//            the end of the side (straight, or the end of the ellipse in an oval) to the end stand
//   open   = straight end stand, its two corners are never built
// In an oval with the track on, a straight end stays outside the track bend (endOffset).

import { SEAT_WIDTH } from './constants'
import { defaultFreePoints, type FreeCurve, freeCurve, freeSectionPath } from './freePlan'
import { arcPath, type PlanPath, type PlanPoint, straightPath } from './meshBuilder'
import { firstRowDistance, hasTrack, type OvalOffset, ovalExponent, ovalKeepOut, ovalOffset } from './ovalLayout'
import { OVAL_EXPONENT, superellipseAngleAtX, superellipseAngleAtZ, superellipsePoint, superellipseZAtX } from './superellipse'
import type { Corner, EndStyle, Section, SectionPlacement, Side, StadiumEnd, StadiumShape, StadiumSpec } from './spec'
import { TRACK_OUTER_RADIUS, TRACK_STANDS_MARGIN, TRACK_STRAIGHT } from './track'
import { sectionTransform } from './standGeometry'

/**
 * Everything the plans need to know about the stadium shape: the shape itself and,
 * for an oval, the offsets of its ellipses (computed once from the spec, see resolvePlanLayout).
 */
export interface PlanLayout {
  shape: StadiumShape
  oval: OvalOffset
  /** Style of each end (behind the goals). */
  ends: Record<StadiumEnd, EndStyle>
  /** Oval with track: extra distance of a straight end, so it stays outside the track bend. */
  endOffset: number
  /** Oval: exponent n of the rings (2 = ellipse; phase 25). */
  exponent: number
  /** Free plan (phase 28): the sampled base curve (see freePlan.ts). Only with shape 'free'. */
  free?: FreeCurve
}

const SAME_ENDS: Record<StadiumEnd, EndStyle> = { north: 'same', south: 'same' }

/** A layout with just a shape (for an oval, use resolvePlanLayout to get real offsets). */
export function shapeLayout(
  shape: StadiumShape,
  oval: OvalOffset = { x: 0, z: 0 },
  ends: Record<StadiumEnd, EndStyle> = SAME_ENDS,
  endOffset = 0,
  exponent: number = OVAL_EXPONENT.ellipse,
): PlanLayout {
  return { shape, oval, ends, endOffset, exponent }
}

/**
 * The free curve of a set of points, made once: many parts of the stadium resolve the layout again,
 * and the curve does not change while only other things change. The last few are kept.
 */
const freeCurves: { key: string; curve: FreeCurve }[] = []
function cachedFreeCurve(points: readonly (readonly [number, number])[], field: Pick<StadiumSpec['field'], 'length' | 'width'>): FreeCurve {
  const key = JSON.stringify([points, field.length, field.width])
  const found = freeCurves.find((entry) => entry.key === key)
  if (found) return found.curve
  const curve = freeCurve(points, field)
  freeCurves.unshift({ key, curve })
  if (freeCurves.length > 8) freeCurves.pop()
  return curve
}

/** The layout the default (rounded) stadium uses. */
export const ROUNDED_LAYOUT: PlanLayout = shapeLayout('rounded')

/** The plan layout of a stadium: its shape and, for an oval, where the ellipses go. */
export function resolvePlanLayout(spec: Pick<StadiumSpec, 'layout' | 'tiers' | 'field'>): PlanLayout {
  // Free plan (phase 28): its own curve; straight ends are not part of it (yet).
  if (spec.layout.shape === 'free') {
    const points = spec.layout.free?.points ?? defaultFreePoints(spec.field)
    return { ...shapeLayout('free'), free: cachedFreeCurve(points, spec.field) }
  }
  const ends = spec.layout.ends ?? SAME_ENDS
  if (spec.layout.shape !== 'oval') return shapeLayout(spec.layout.shape, undefined, ends)
  const firstRow = firstRowDistance(spec)
  const exponent = ovalExponent(spec)
  const oval = ovalOffset(spec.field, firstRow, spec.layout.ovalEndSpace, ovalKeepOut(spec), exponent)
  // A straight end must stay outside the track bend (plus the margin).
  const trackEnd = TRACK_STRAIGHT / 2 + TRACK_OUTER_RADIUS + TRACK_STANDS_MARGIN
  const endOffset = hasTrack(spec) ? Math.max(0, trackEnd - spec.field.length / 2 - firstRow) : 0
  return shapeLayout('oval', oval, ends, endOffset, exponent)
}

/** The end (behind a goal) a side or corner belongs to, or null for the touchline sides. */
export function placementEnd(placement: SectionPlacement): StadiumEnd | null {
  if (placement.kind === 'side') {
    return placement.side === 'north' || placement.side === 'south' ? placement.side : null
  }
  return placement.corner === 'ne' || placement.corner === 'nw' ? 'north' : 'south'
}

/** The style that applies to a section: its end's style (touchline sides are always "same"). */
function endStyleOf(placement: SectionPlacement, layout: PlanLayout): EndStyle {
  const end = placementEnd(placement)
  return end ? layout.ends[end] : 'same'
}

/** Straight slices of an oval side and of an oval corner. */
export const OVAL_SIDE_SEGMENTS = 32
export const OVAL_CORNER_SEGMENTS = 16

/** Number of straight slices used to draw a 90° corner arc. */
export const CORNER_SEGMENTS = 32

/**
 * Square corners: each leg of the "L" gives up one seat width next to the corner point,
 * so the seats of the two legs never bump into each other.
 */
export const SQUARE_CORNER_GAP = SEAT_WIDTH

/** Where the seats of a row go: a straight line (start -> end) or an arc around the local origin. */
export type SeatLeg =
  | { kind: 'line'; start: PlanPoint; end: PlanPoint }
  | { kind: 'arc'; radius: number; from: number; to: number }
  | { kind: 'polyline'; points: PlanPoint[] }

export interface SectionPlan {
  path: PlanPath
  seatLegs: (d: number) => SeatLeg[]
}

/** Length of a straight side: east/west follow the touchlines, north/south the goal lines. */
export function sideLength(side: Side, field: StadiumSpec['field']): number {
  return side === 'east' || side === 'west' ? field.length : field.width
}

/** Length of a seat leg, in meters. */
export function legLength(leg: SeatLeg): number {
  if (leg.kind === 'line') return Math.hypot(leg.end[0] - leg.start[0], leg.end[1] - leg.start[1])
  if (leg.kind === 'arc') return leg.radius * (leg.to - leg.from)
  let total = 0
  for (let i = 1; i < leg.points.length; i++) {
    total += Math.hypot(leg.points[i][0] - leg.points[i - 1][0], leg.points[i][1] - leg.points[i - 1][1])
  }
  return total
}

/**
 * Ring angles (point = superellipsePoint(a, b, n, t), world frame) where each section starts and ends.
 * Paths go the way t DECREASES, so "outward" is on the left (see meshBuilder PlanPath).
 * t1: where the ellipse crosses x = length/2; t2: where it crosses z = width/2.
 */
function ovalSectionAngles(placement: SectionPlacement, t1: number, t2: number): [number, number] {
  const pi = Math.PI
  if (placement.kind === 'side') {
    switch (placement.side) {
      case 'east':
        return [pi - t1, t1]
      case 'north':
        return [t2, -t2]
      case 'west':
        return [-t1, -pi + t1]
      case 'south':
        return [-pi + t2, -pi - t2]
    }
  }
  switch (placement.corner) {
    case 'ne':
      return [t1, t2]
    case 'nw':
      return [-t2, -t1]
    case 'sw':
      return [-pi + t1, -pi + t2]
    case 'se':
      return [-pi - t2, -pi - t1]
  }
}

/** The plan of one section of an oval stadium: a piece of the ring (superellipse), in the section's local frame. */
function ovalPlan(placement: SectionPlacement, field: StadiumSpec['field'], oval: OvalOffset, exponent: number): SectionPlan {
  const transform = sectionTransform(placement, field)
  const cos = Math.cos(transform.rotationY)
  const sin = Math.sin(transform.rotationY)
  // Squarer rings bend more sharply in the corners: twice the pieces keeps the drawing within 5 cm of
  // the real curve up to n = 6 (tested); the ellipse keeps its count.
  const segments = (placement.kind === 'side' ? OVAL_SIDE_SEGMENTS : OVAL_CORNER_SEGMENTS) * (exponent === 2 ? 1 : 2)
  const halfLength = field.length / 2
  const halfWidth = field.width / 2
  const path: PlanPath = (d) => {
    const a = halfLength + d + oval.x
    const b = halfWidth + d + oval.z
    const t1 = superellipseAngleAtX(a, exponent, halfLength)
    const t2 = superellipseAngleAtZ(b, exponent, halfWidth)
    const [from, to] = ovalSectionAngles(placement, t1, t2)
    const points: PlanPoint[] = []
    for (let k = 0; k <= segments; k++) {
      const t = from + ((to - from) * k) / segments
      // World point -> section local frame (undo the move, then the turn; see applyTransform).
      const [px, pz] = superellipsePoint(a, b, exponent, t)
      const x = px - transform.position[0]
      const z = pz - transform.position[2]
      points.push([x * cos - z * sin, x * sin + z * cos])
    }
    return points
  }
  return { path, seatLegs: (d) => [{ kind: 'polyline', points: path(d) }] }
}

/**
 * A corner closed at a right angle: an "L" around the field corner, in the corner's local frame.
 * `first(d)` is how far out the section where the corner starts reaches (local z of the first
 * leg) and `second(d)` the section where it ends (local x of the second leg).
 * Each leg gives up SQUARE_CORNER_GAP next to the corner point, so the seats never bump.
 */
function lCornerPlan(first: (d: number) => number, second: (d: number) => number): SectionPlan {
  return {
    path: (d) => {
      const a = first(d)
      const b = second(d)
      return [
        [0, a],
        [b, a],
        [b, 0],
      ]
    },
    seatLegs: (d) => {
      const a = first(d)
      const b = second(d)
      return [
        { kind: 'line', start: [0, a], end: [Math.max(0, b - SQUARE_CORNER_GAP), a] },
        { kind: 'line', start: [b, Math.max(0, a - SQUARE_CORNER_GAP)], end: [b, 0] },
      ]
    },
  }
}

/** A straight stand along a side, `extra` meters farther out than d. */
function straightPlan(length: number, extra = 0): SectionPlan {
  return {
    path: (d) => straightPath(length)(d + extra),
    seatLegs: (d) => [{ kind: 'line', start: [-length / 2, d + extra], end: [length / 2, d + extra] }],
  }
}

/** Corners whose arc starts at the touchline side (the others start at the end). */
const STARTS_AT_TOUCHLINE: Record<Corner, boolean> = { ne: true, nw: false, sw: true, se: false }

/** The plan of one section in a stadium of the given layout. */
export function sectionPlan(placement: SectionPlacement, layout: PlanLayout, field: StadiumSpec['field']): SectionPlan {
  const shape = layout.shape
  const style = endStyleOf(placement, layout)

  if (style !== 'same') {
    // A straight end, or a corner closed at a right angle next to it.
    const endOut = (d: number) => d + (shape === 'oval' ? layout.endOffset : 0)
    if (placement.kind === 'side') return straightPlan(sideLength(placement.side, field), endOut(0))
    // How far out the touchline side reaches where it meets the corner (x = ±length/2):
    // straight sides reach d; an oval side ends where its ellipse crosses that line.
    const sideOut = (d: number) => {
      if (shape !== 'oval') return d
      const a = field.length / 2 + d + layout.oval.x
      const b = field.width / 2 + d + layout.oval.z
      return superellipseZAtX(a, b, layout.exponent, field.length / 2) - field.width / 2
    }
    return STARTS_AT_TOUCHLINE[placement.corner] ? lCornerPlan(sideOut, endOut) : lCornerPlan(endOut, sideOut)
  }

  if (shape === 'oval') return ovalPlan(placement, field, layout.oval, layout.exponent)
  if (shape === 'free') {
    const path = freeSectionPath(layout.free ?? cachedFreeCurve(defaultFreePoints(field), field), placement, field)
    return { path, seatLegs: (d) => [{ kind: 'polyline', points: path(d) }] }
  }
  if (placement.kind === 'side') return straightPlan(sideLength(placement.side, field))
  if (shape === 'square') return lCornerPlan((d) => d, (d) => d)
  return {
    path: arcPath(CORNER_SEGMENTS),
    seatLegs: (d) => [{ kind: 'arc', radius: d, from: 0, to: Math.PI / 2 }],
  }
}

/** The part of the layout that decides which sections exist (shape and ends), from the spec's layout. */
export function sectionsLayout(layout: StadiumSpec['layout']): PlanLayout {
  return shapeLayout(layout.shape, undefined, layout.shape === 'free' ? SAME_ENDS : (layout.ends ?? SAME_ENDS))
}

/** Whether a corner can be built in this layout (not in an open end, nor in a rectangular shape). */
export function isCornerAvailable(placement: SectionPlacement, layout: PlanLayout | StadiumShape): boolean {
  if (placement.kind !== 'corner') return true
  const plan = typeof layout === 'string' ? shapeLayout(layout) : layout
  const style = endStyleOf(placement, plan)
  if (style === 'open') return false
  if (style === 'closed') return true
  return plan.shape !== 'rectangular'
}

/** Whether a section is really built: turned on, and the layout has it (see isCornerAvailable). */
export function isSectionBuilt(section: Pick<Section, 'enabled' | 'placement'>, layout: PlanLayout | StadiumShape): boolean {
  return section.enabled && isCornerAvailable(section.placement, layout)
}
