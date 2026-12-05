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

import { SEAT_WIDTH } from './constants'
import { arcPath, type PlanPath, type PlanPoint, straightPath } from './meshBuilder'
import type { Section, SectionPlacement, Side, StadiumShape, StadiumSpec } from './spec'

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
  return leg.kind === 'line'
    ? Math.hypot(leg.end[0] - leg.start[0], leg.end[1] - leg.start[1])
    : leg.radius * (leg.to - leg.from)
}

/** Square corner: an "L" from the end of one side, around the field corner, to the end of the next. */
const squareCornerPath: PlanPath = (d) => [
  [0, d],
  [d, d],
  [d, 0],
]

/** The plan of one section in a stadium of the given shape. */
export function sectionPlan(placement: SectionPlacement, shape: StadiumShape, field: StadiumSpec['field']): SectionPlan {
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
