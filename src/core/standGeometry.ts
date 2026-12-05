// Geometry of a straight-side stand (the concrete), as plain number arrays.
// Pure functions: no React, no three.js.
//
// Every side is built in the same LOCAL frame, then moved into place:
//   u = along the side (local X), centered on 0, from -length/2 to +length/2
//   d = distance out from the field line (local Z), growing away from the field
//   y = height (Y)
// sideTransform() says how to rotate and move that local frame for each side.
//
// Corners use a local frame centered on the field corner: a point at distance r
// and angle θ (0 to 90°) is (r·sin θ, y, r·cos θ). θ = 0 points along local +Z,
// θ = 90° along local +X. cornerTransform() places each corner.

import { sideLength } from './capacity'
import {
  cornerDirection,
  cornerPoint,
  type MeshData,
  mergeMeshData,
  type ProfilePoint,
  TriangleBuilder,
  type Vec3,
} from './meshBuilder'
import type { Corner, SectionPlacement, Side, StadiumSpec, Tier } from './spec'
import { OVERHANG_THICKNESS, rowRise } from './tierLayout'

/** One step of the stand, seen from the side. */
export interface Step {
  /** Front and back edge of the step's floor (tread), measured from the field line. */
  dStart: number
  dEnd: number
  /** Height of the step's floor. */
  y: number
}

export type StepTier = Pick<Tier, 'rows' | 'rowDepth' | 'riserHeight' | 'rake' | 'topRiserHeight' | 'baseHeight' | 'setback'> & {
  /** Overhang: distance from the field line where ground support starts (rows in front of it hang). See resolveTiers. */
  supportFrom?: number
}

/** The stair profile: one step per row, starting at (setback, baseHeight). Step heights follow the rake (rowRise). */
export function buildStepProfile(tier: StepTier): Step[] {
  const steps: Step[] = []
  for (let row = 0; row < tier.rows; row++) {
    const dStart = tier.setback + row * tier.rowDepth
    steps.push({ dStart, dEnd: dStart + tier.rowDepth, y: tier.baseHeight + rowRise(tier, row) })
  }
  return steps
}

/** Triangle data of a stand (same format as every generated mesh). */
export type StandGeometryData = MeshData

/**
 * A stand split into the parts that get different colors (see docs/ARQUITETURA.md):
 * - steps: treads, risers and end caps (concrete)
 * - frontWall: the low wall between the field and the first row (club secondary color)
 * - backWall: the outside wall behind the last row (club primary color)
 */
export interface StandParts {
  steps: MeshData
  frontWall: MeshData
  backWall: MeshData
}

function buildParts(steps: TriangleBuilder, frontWall: TriangleBuilder, backWall: TriangleBuilder): StandParts {
  return { steps: steps.build(), frontWall: frontWall.build(), backWall: backWall.build() }
}

/** All the parts of a stand as one mesh. */
export function mergeStandParts(parts: StandParts): StandGeometryData {
  return mergeMeshData([parts.steps, parts.frontWall, parts.backWall])
}

const LEFT_END: Vec3 = [-1, 0, 0]
const RIGHT_END: Vec3 = [1, 0, 0]

/**
 * A vertical slice of the stand, seen from the side: concrete from `bottom` to `top`,
 * between dStart and dEnd. bottom = 0 when it stands on the ground; above 0 when it
 * hangs over the tier below (overhang, phase 10).
 */
export interface StandColumn {
  dStart: number
  dEnd: number
  top: number
  bottom: number
}

/**
 * Splits the stand into columns. Rows in front of `tier.supportFrom` (where the tier
 * below ends) hang: their concrete is only OVERHANG_THICKNESS deep. A row that crosses
 * supportFrom is split in two. Without supportFrom, every column stands on the ground.
 */
export function buildStandColumns(tier: StepTier): StandColumn[] {
  const support = tier.supportFrom ?? -Infinity
  const hanging = (y: number) => Math.max(0, y - OVERHANG_THICKNESS)
  const columns: StandColumn[] = []
  for (const step of buildStepProfile(tier)) {
    if (step.dEnd <= support) {
      columns.push({ dStart: step.dStart, dEnd: step.dEnd, top: step.y, bottom: hanging(step.y) })
    } else if (step.dStart >= support) {
      columns.push({ dStart: step.dStart, dEnd: step.dEnd, top: step.y, bottom: 0 })
    } else {
      columns.push({ dStart: step.dStart, dEnd: support, top: step.y, bottom: hanging(step.y) })
      columns.push({ dStart: support, dEnd: step.dEnd, top: step.y, bottom: 0 })
    }
  }
  return columns
}

/**
 * Draws one surface of the stand that runs along the whole side (or arc), from profile
 * point a to b, facing `normal` (given in the (d, y) plane: [toward d, toward y]).
 */
type SurfaceEmitter = (out: TriangleBuilder, a: ProfilePoint, b: ProfilePoint, normal: ProfilePoint) => void
/** Draws the two end caps of one column. */
type CapEmitter = (out: TriangleBuilder, column: StandColumn) => void

/** Surfaces of a stand, shared by straight sides and corners (only the way of drawing changes). */
function buildPartsFromColumns(columns: StandColumn[], surface: SurfaceEmitter, caps: CapEmitter): StandParts {
  const out = new TriangleBuilder()
  const front = new TriangleBuilder()
  const back = new TriangleBuilder()
  if (columns.length === 0) return buildParts(out, front, back)
  const first = columns[0]
  const last = columns[columns.length - 1]

  // Front wall: the face of the first row toward the field.
  if (first.top > first.bottom) surface(front, [first.dStart, first.bottom], [first.dStart, first.top], [-1, 0])

  columns.forEach((column, i) => {
    // Tread: the floor of the step, where the seats stand.
    surface(out, [column.dStart, column.top], [column.dEnd, column.top], [0, 1])
    // Underside of a hanging row (seen from the tier below).
    if (column.bottom > 0) surface(out, [column.dStart, column.bottom], [column.dEnd, column.bottom], [0, -1])
    if (column.top > column.bottom) caps(out, column)

    const next = columns[i + 1]
    if (!next) return
    const d = column.dEnd
    // Riser: the small vertical front of the next step.
    if (next.top > column.top) surface(out, [d, column.top], [d, next.top], [-1, 0])
    // Under a hanging part, each row is a step higher than the one in front of it.
    if (next.bottom > column.bottom) surface(out, [d, column.bottom], [d, next.bottom], [1, 0])
    // Where the tier starts standing on the ground again: a wall facing the field.
    if (next.bottom < column.bottom) surface(out, [d, next.bottom], [d, column.bottom], [-1, 0])
  })

  // Back wall: behind the last row.
  if (last.top > last.bottom) surface(back, [last.dEnd, last.bottom], [last.dEnd, last.top], [1, 0])

  return buildParts(out, front, back)
}

/**
 * The concrete of a straight stand: the stair profile stretched along the side.
 * Surfaces: front wall, treads, risers, back wall, the staircase-shaped end caps and,
 * for hanging rows, their underside. Parts on the ground have no bottom face.
 */
export function buildSideStandParts(tier: StepTier, length: number): StandParts {
  if (length <= 0) return buildPartsFromColumns([], () => {}, () => {})
  const u0 = -length / 2
  const u1 = length / 2
  const surface: SurfaceEmitter = (out, a, b, [nd, ny]) =>
    out.quad([u0, a[1], a[0]], [u1, a[1], a[0]], [u1, b[1], b[0]], [u0, b[1], b[0]], [0, ny, nd])
  const caps: CapEmitter = (out, c) => {
    for (const [u, normal] of [[u0, LEFT_END], [u1, RIGHT_END]] as const) {
      out.quad([u, c.bottom, c.dStart], [u, c.bottom, c.dEnd], [u, c.top, c.dEnd], [u, c.top, c.dStart], normal)
    }
  }
  return buildPartsFromColumns(buildStandColumns(tier), surface, caps)
}

/** The whole concrete of a straight stand as one mesh. */
export function buildSideStandGeometry(tier: StepTier, length: number): StandGeometryData {
  return mergeStandParts(buildSideStandParts(tier, length))
}

/** Where a side or corner goes: rotate its local frame around Y, then move it. */
export interface PlacementTransform {
  position: Vec3
  rotationY: number
}

/**
 * Places the local frame of a side so that local "d" points away from the field:
 *   east (+Z): no rotation        west (-Z): half turn
 *   north (+X): quarter turn      south (-X): quarter turn the other way
 */
export function sideTransform(side: Side, field: StadiumSpec['field']): PlacementTransform {
  const halfLength = field.length / 2
  const halfWidth = field.width / 2
  switch (side) {
    case 'east':
      return { position: [0, 0, halfWidth], rotationY: 0 }
    case 'west':
      return { position: [0, 0, -halfWidth], rotationY: Math.PI }
    case 'north':
      return { position: [halfLength, 0, 0], rotationY: Math.PI / 2 }
    case 'south':
      return { position: [-halfLength, 0, 0], rotationY: -Math.PI / 2 }
  }
}

/** Applies a PlacementTransform to a local point (same math three.js uses for a Y rotation). */
export function applyTransform(transform: PlacementTransform, point: Vec3): Vec3 {
  const cos = Math.cos(transform.rotationY)
  const sin = Math.sin(transform.rotationY)
  const [x, y, z] = point
  return [
    x * cos + z * sin + transform.position[0],
    y + transform.position[1],
    -x * sin + z * cos + transform.position[2],
  ]
}

/** Number of straight slices used to draw a 90° corner arc. */
export const CORNER_SEGMENTS = 32

/**
 * The concrete of a corner: the same columns swept around a 90° arc centered on
 * the field corner, in `segments` straight slices, with end caps where it meets the sides.
 */
export function buildCornerStandParts(tier: StepTier, segments = CORNER_SEGMENTS): StandParts {
  if (segments < 1) return buildPartsFromColumns([], () => {}, () => {})
  const sliceAngle = Math.PI / 2 / segments
  const surface: SurfaceEmitter = (out, a, b, [nd, ny]) => {
    for (let k = 0; k < segments; k++) {
      const t0 = k * sliceAngle
      const t1 = (k + 1) * sliceAngle
      const outward = cornerDirection((t0 + t1) / 2)
      out.quad(
        cornerPoint(a[0], a[1], t0),
        cornerPoint(a[0], a[1], t1),
        cornerPoint(b[0], b[1], t1),
        cornerPoint(b[0], b[1], t0),
        [outward[0] * nd, ny, outward[2] * nd],
      )
    }
  }
  // At θ = 0 the cap faces local -X, at θ = 90° it faces local -Z.
  const capSides: [number, Vec3][] = [
    [0, [-1, 0, 0]],
    [Math.PI / 2, [0, 0, -1]],
  ]
  const caps: CapEmitter = (out, c) => {
    for (const [theta, normal] of capSides) {
      out.quad(
        cornerPoint(c.dStart, c.bottom, theta),
        cornerPoint(c.dEnd, c.bottom, theta),
        cornerPoint(c.dEnd, c.top, theta),
        cornerPoint(c.dStart, c.top, theta),
        normal,
      )
    }
  }
  return buildPartsFromColumns(buildStandColumns(tier), surface, caps)
}

/** The whole concrete of a corner as one mesh. */
export function buildCornerStandGeometry(tier: StepTier, segments = CORNER_SEGMENTS): StandGeometryData {
  return mergeStandParts(buildCornerStandParts(tier, segments))
}

/**
 * Places the local frame of a corner on its field corner. The arc goes from the
 * end of one side to the end of the next:
 *   ne: east -> north    nw: north -> west    sw: west -> south    se: south -> east
 */
export function cornerTransform(corner: Corner, field: StadiumSpec['field']): PlacementTransform {
  const halfLength = field.length / 2
  const halfWidth = field.width / 2
  switch (corner) {
    case 'ne':
      return { position: [halfLength, 0, halfWidth], rotationY: 0 }
    case 'nw':
      return { position: [halfLength, 0, -halfWidth], rotationY: Math.PI / 2 }
    case 'sw':
      return { position: [-halfLength, 0, -halfWidth], rotationY: Math.PI }
    case 'se':
      return { position: [-halfLength, 0, halfWidth], rotationY: -Math.PI / 2 }
  }
}

/** Where any section (side or corner) goes. */
export function sectionTransform(placement: SectionPlacement, field: StadiumSpec['field']): PlacementTransform {
  return placement.kind === 'side' ? sideTransform(placement.side, field) : cornerTransform(placement.corner, field)
}

/** The concrete of any section (side or corner), in its local frame. The tier must be resolved. */
export function buildSectionGeometry(
  placement: SectionPlacement,
  tier: StepTier,
  field: StadiumSpec['field'],
): StandGeometryData {
  return mergeStandParts(buildSectionStandParts(placement, tier, field))
}

/** The parts (steps, front wall, back wall) of any section, in its local frame. The tier must be resolved. */
export function buildSectionStandParts(
  placement: SectionPlacement,
  tier: StepTier,
  field: StadiumSpec['field'],
): StandParts {
  return placement.kind === 'side'
    ? buildSideStandParts(tier, sideLength(placement.side, field))
    : buildCornerStandParts(tier)
}
