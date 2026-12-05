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
//                 corners still join exactly and can still be turned on and off

import { SEAT_WIDTH } from './constants'
import { arcPath, type PlanPath, type PlanPoint, straightPath } from './meshBuilder'
import { firstRowDistance, type OvalOffset, ovalKeepOut, ovalOffset } from './ovalLayout'
import type { Section, SectionPlacement, Side, StadiumShape, StadiumSpec } from './spec'
import { sectionTransform } from './standGeometry'

/**
 * Everything the plans need to know about the stadium shape: the shape itself and,
 * for an oval, the offsets of its ellipses (computed once from the spec, see resolvePlanLayout).
 */
export interface PlanLayout {
  shape: StadiumShape
  oval: OvalOffset
}

/** A layout with just a shape (for an oval, use resolvePlanLayout to get real offsets). */
export function shapeLayout(shape: StadiumShape, oval: OvalOffset = { x: 0, z: 0 }): PlanLayout {
  return { shape, oval }
}

/** The layout the default (rounded) stadium uses. */
export const ROUNDED_LAYOUT: PlanLayout = shapeLayout('rounded')

/** The plan layout of a stadium: its shape and, for an oval, where the ellipses go. */
export function resolvePlanLayout(spec: Pick<StadiumSpec, 'layout' | 'tiers' | 'field'>): PlanLayout {
  if (spec.layout.shape !== 'oval') return shapeLayout(spec.layout.shape)
  return shapeLayout('oval', ovalOffset(spec.field, firstRowDistance(spec), spec.layout.ovalEndSpace, ovalKeepOut(spec)))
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
 * Ellipse angles (point = (a·cos t, b·sin t), world frame) where each section starts and ends.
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

/** The plan of one section of an oval stadium: a piece of ellipse, in the section's local frame. */
function ovalPlan(placement: SectionPlacement, field: StadiumSpec['field'], oval: OvalOffset): SectionPlan {
  const transform = sectionTransform(placement, field)
  const cos = Math.cos(transform.rotationY)
  const sin = Math.sin(transform.rotationY)
  const segments = placement.kind === 'side' ? OVAL_SIDE_SEGMENTS : OVAL_CORNER_SEGMENTS
  const halfLength = field.length / 2
  const halfWidth = field.width / 2
  const path: PlanPath = (d) => {
    const a = halfLength + d + oval.x
    const b = halfWidth + d + oval.z
    const t1 = Math.acos(Math.min(1, halfLength / a))
    const t2 = Math.asin(Math.min(1, halfWidth / b))
    const [from, to] = ovalSectionAngles(placement, t1, t2)
    const points: PlanPoint[] = []
    for (let k = 0; k <= segments; k++) {
      const t = from + ((to - from) * k) / segments
      // World point -> section local frame (undo the move, then the turn; see applyTransform).
      const x = a * Math.cos(t) - transform.position[0]
      const z = b * Math.sin(t) - transform.position[2]
      points.push([x * cos - z * sin, x * sin + z * cos])
    }
    return points
  }
  return { path, seatLegs: (d) => [{ kind: 'polyline', points: path(d) }] }
}

/** Square corner: an "L" from the end of one side, around the field corner, to the end of the next. */
const squareCornerPath: PlanPath = (d) => [
  [0, d],
  [d, d],
  [d, 0],
]

/** The plan of one section in a stadium of the given layout. */
export function sectionPlan(placement: SectionPlacement, layout: PlanLayout, field: StadiumSpec['field']): SectionPlan {
  const shape = layout.shape
  if (shape === 'oval') return ovalPlan(placement, field, layout.oval)
  if (placement.kind === 'side') {
    const length = sideLength(placement.side, field)
    return {
      path: straightPath(length),
      seatLegs: (d) => [{ kind: 'line', start: [-length / 2, d], end: [length / 2, d] }],
    }
  }
  if (shape === 'square') {
    return {
      path: squareCornerPath,
      seatLegs: (d) => {
        const legEnd = Math.max(0, d - SQUARE_CORNER_GAP)
        return [
          { kind: 'line', start: [0, d], end: [legEnd, d] },
          { kind: 'line', start: [d, legEnd], end: [d, 0] },
        ]
      },
    }
  }
  return {
    path: arcPath(CORNER_SEGMENTS),
    seatLegs: (d) => [{ kind: 'arc', radius: d, from: 0, to: Math.PI / 2 }],
  }
}

/** Whether a section is really built: turned on, and its shape has it (rectangular stadiums have no corners). */
export function isSectionBuilt(section: Pick<Section, 'enabled' | 'placement'>, shape: StadiumShape): boolean {
  return section.enabled && !(shape === 'rectangular' && section.placement.kind === 'corner')
}

/** Whether this shape has corner stands at all. */
export function shapeHasCorners(shape: StadiumShape): boolean {
  return shape !== 'rectangular'
}
