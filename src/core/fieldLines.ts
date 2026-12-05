// Computes the painted markings of the pitch as simple flat shapes.
// Pure function: no React, no three.js. The scene (Field.tsx) just draws
// whatever this returns.

import {
  CENTER_CIRCLE_RADIUS,
  CENTER_SPOT_RADIUS,
  GOAL_AREA_DEPTH,
  GOAL_AREA_WIDTH,
  LINE_WIDTH,
  PENALTY_AREA_DEPTH,
  PENALTY_AREA_WIDTH,
} from './constants'

/** A straight line: a thin rectangle lying on the ground. */
export interface StripLine {
  kind: 'strip'
  /** Center of the rectangle. */
  x: number
  z: number
  /** Size along X and along Z. */
  sizeX: number
  sizeZ: number
}

/** A circle line (only the outline is painted). */
export interface RingLine {
  kind: 'ring'
  x: number
  z: number
  innerRadius: number
  outerRadius: number
}

/** A filled circle, like the center spot. */
export interface SpotLine {
  kind: 'spot'
  x: number
  z: number
  radius: number
}

export type FieldLine = StripLine | RingLine | SpotLine

export interface FieldSize {
  length: number
  width: number
}

/** A line along the X axis, from x1 to x2, at height z. */
function stripAlongX(x1: number, x2: number, z: number, lineWidth: number): StripLine {
  return { kind: 'strip', x: (x1 + x2) / 2, z, sizeX: Math.abs(x2 - x1), sizeZ: lineWidth }
}

/** A line along the Z axis, from z1 to z2, at position x. */
function stripAlongZ(z1: number, z2: number, x: number, lineWidth: number): StripLine {
  return { kind: 'strip', x, z: (z1 + z2) / 2, sizeX: lineWidth, sizeZ: Math.abs(z2 - z1) }
}

/**
 * A box drawn in front of one goal (penalty area or goal area).
 * Only 3 sides: the 4th side is the goal line, already drawn by the outline.
 * `direction` is -1 for the goal at negative X, +1 for the goal at positive X.
 */
function goalBox(
  goalLineX: number,
  direction: -1 | 1,
  boxWidth: number,
  boxDepth: number,
  lineWidth: number,
): StripLine[] {
  const frontX = goalLineX - direction * boxDepth
  const halfWidth = boxWidth / 2
  return [
    stripAlongZ(-halfWidth, halfWidth, frontX, lineWidth), // front edge
    stripAlongX(goalLineX, frontX, -halfWidth, lineWidth), // side edge
    stripAlongX(goalLineX, frontX, halfWidth, lineWidth), // other side edge
  ]
}

/**
 * Returns all basic markings of a pitch of the given size.
 * Each line is centered on its official measurement.
 */
export function computeFieldLines(field: FieldSize, lineWidth = LINE_WIDTH): FieldLine[] {
  const halfLength = field.length / 2
  const halfWidth = field.width / 2

  const lines: FieldLine[] = [
    // Outline: two touchlines (along X) and two goal lines (along Z).
    stripAlongX(-halfLength, halfLength, -halfWidth, lineWidth),
    stripAlongX(-halfLength, halfLength, halfWidth, lineWidth),
    stripAlongZ(-halfWidth, halfWidth, -halfLength, lineWidth),
    stripAlongZ(-halfWidth, halfWidth, halfLength, lineWidth),
    // Halfway line.
    stripAlongZ(-halfWidth, halfWidth, 0, lineWidth),
    // Center circle and center spot.
    {
      kind: 'ring',
      x: 0,
      z: 0,
      innerRadius: CENTER_CIRCLE_RADIUS - lineWidth / 2,
      outerRadius: CENTER_CIRCLE_RADIUS + lineWidth / 2,
    },
    { kind: 'spot', x: 0, z: 0, radius: CENTER_SPOT_RADIUS },
  ]

  // Penalty areas and goal areas at both ends.
  for (const direction of [-1, 1] as const) {
    const goalLineX = direction * halfLength
    lines.push(...goalBox(goalLineX, direction, PENALTY_AREA_WIDTH, PENALTY_AREA_DEPTH, lineWidth))
    lines.push(...goalBox(goalLineX, direction, GOAL_AREA_WIDTH, GOAL_AREA_DEPTH, lineWidth))
  }

  return lines
}
