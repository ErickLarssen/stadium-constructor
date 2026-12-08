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

import {
  arcPath,
  cross,
  dot,
  type MeshData,
  mergeMeshData,
  pathCaps,
  pathSurface,
  type PlanPath,
  type PlanPoint,
  polylineLength,
  subPath,
  type ProfilePoint,
  straightPath,
  subtract,
  TriangleBuilder,
  type Vec3,
} from './meshBuilder'
import { CORNER_SEGMENTS, type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'

export { CORNER_SEGMENTS }
import type { Corner, SectionPlacement, Side, StadiumSpec, Tier } from './spec'
import { OVERHANG_THICKNESS, rowRise, type BoxBand } from './tierLayout'
import { type CornerTransition, sliceColumns, transitionFrame } from './transitionCorner'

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
  /** Boxes under this tier: between `from` and `to` the concrete stops at `ceiling` (the box room is below). */
  boxBand?: Pick<BoxBand, 'from' | 'to' | 'ceiling'>
  /** Phase 26: a corner between two sides with different measures (a ramp, see transitionCorner.ts). */
  transition?: CornerTransition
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
  return tier.boxBand ? cutBoxBand(columns, tier.boxBand) : columns
}

/**
 * Makes room for the boxes: columns between band.from and band.to stop at band.ceiling
 * (the box room is below it). Columns that cross from or to are split there.
 */
function cutBoxBand(columns: StandColumn[], band: Pick<BoxBand, 'from' | 'to' | 'ceiling'>): StandColumn[] {
  const out: StandColumn[] = []
  for (const column of columns) {
    const cuts = [column.dStart, ...[band.from, band.to].filter((d) => d > column.dStart && d < column.dEnd), column.dEnd]
    for (let i = 1; i < cuts.length; i++) {
      const piece = { ...column, dStart: cuts[i - 1], dEnd: cuts[i] }
      const inside = piece.dStart >= band.from && piece.dEnd <= band.to
      out.push(inside ? { ...piece, bottom: Math.max(piece.bottom, band.ceiling) } : piece)
    }
  }
  return out
}

/**
 * The concrete of a stand swept along a plan path (see sectionPlan.ts): front wall,
 * treads, risers, back wall, end caps and, for hanging rows, their underside.
 * Straight sides, arcs and square corners only differ in the path.
 */
export function buildStandPartsAlongPath(tier: StepTier, path: PlanPath, cut?: StandCut | readonly StandCut[]): StandParts {
  const out = new TriangleBuilder()
  const front = new TriangleBuilder()
  const back = new TriangleBuilder()
  const columns = buildStandColumns(tier)
  if (columns.length === 0) return buildParts(out, front, back)
  const cuts: StandCut[] = (cut === undefined ? [] : Array.isArray(cut) ? [...(cut as readonly StandCut[])] : [cut as StandCut]).filter((c) => c.holes(c.from).length > 0)
  if (cuts.length === 0) {
    sweepColumns(columns, path, out, front, back)
    return buildParts(out, front, back)
  }
  // Vomitories and the tunnel trench: the stand is built in strips along the row. In the strips
  // of the openings, the rows of the opening are lowered to its floor (a trench cut into the
  // steps); the faces where the strips meet are the walls of the trench, flush with the steps.
  const lower = (list: StandColumn[], c: StandCut) =>
    list
      .map((column) => {
        const middle = (column.dStart + column.dEnd) / 2
        if (middle < c.from || middle >= c.to) return column
        return { ...column, top: Math.min(column.top, c.floor), bottom: Math.max(0, Math.min(column.bottom, c.floor - OVERHANG_THICKNESS)) }
      })
      .filter((column) => column.top > column.bottom)
  // Every opening as a stretch of the path (fractions, functions of d), with its cut.
  const referenceD = cuts.reduce((sum, c) => sum + (Math.max(c.from, tier.setback) + c.to) / 2, 0) / cuts.length
  const openings = cuts.flatMap((c) => {
    const half = (d: number) => c.halfWidth / Math.max(1e-6, polylineLength(path(d)))
    return c.holes(c.from).map((_: number, k: number) => ({
      cut: c,
      start: (d: number) => Math.max(0, c.holes(d)[k] - half(d)),
      end: (d: number) => Math.min(1, c.holes(d)[k] + half(d)),
    }))
  })
  const edges = [() => 0, ...openings.flatMap((o) => [o.start, o.end]), () => 1].sort((a, b) => a(referenceD) - b(referenceD))
  for (let j = 0; j < edges.length - 1; j++) {
    const a = edges[j]
    const b = edges[j + 1]
    const middle = (a(referenceD) + b(referenceD)) / 2
    if (b(referenceD) - a(referenceD) < 1e-9) continue
    // The cuts whose opening covers this strip (openings may overlap: a vomitory and the tunnel).
    const covering = openings.filter((o) => o.start(referenceD) <= middle && middle <= o.end(referenceD)).map((o) => o.cut)
    const strip = covering.reduce(lower, columns)
    sweepColumns(strip, subPath(path, a, b, referenceD), out, front, back)
  }
  return buildParts(out, front, back)
}

/**
 * A cut in the steps for the vomitories (vomitoryGeometry.ts): the rows whose middle is between
 * `from` and `to` (distances from the field line) are lowered to `floor` around every hole.
 * `holes(d)` = the middles of the openings as fractions (0..1) of the path at d;
 * `halfWidth` = half the width of an opening, in meters.
 */
export interface StandCut {
  from: number
  to: number
  floor: number
  halfWidth: number
  holes: (d: number) => number[]
}

/** The concrete of a list of columns swept along a path (see buildStandPartsAlongPath). */
function sweepColumns(columns: StandColumn[], path: PlanPath, out: TriangleBuilder, front: TriangleBuilder, back: TriangleBuilder) {
  const surface = (target: TriangleBuilder, a: ProfilePoint, b: ProfilePoint, normal: ProfilePoint) =>
    pathSurface(target, path, a, b, normal)
  const first = columns[0]
  const last = columns[columns.length - 1]

  // Front wall: the face of the first row toward the field.
  if (first.top > first.bottom) surface(front, [first.dStart, first.bottom], [first.dStart, first.top], [-1, 0])

  columns.forEach((column, i) => {
    // Tread: the floor of the step, where the seats stand.
    surface(out, [column.dStart, column.top], [column.dEnd, column.top], [0, 1])
    // Underside of a hanging row (seen from the tier below).
    if (column.bottom > 0) surface(out, [column.dStart, column.bottom], [column.dEnd, column.bottom], [0, -1])
    // End caps: the column's outline at both ends of the path.
    if (column.top > column.bottom) {
      pathCaps(out, path, [
        [column.dStart, column.bottom],
        [column.dEnd, column.bottom],
        [column.dEnd, column.top],
        [column.dStart, column.top],
      ])
    }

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
}

/** The concrete of a straight stand: the stair profile stretched along the side. */
export function buildSideStandParts(tier: StepTier, length: number): StandParts {
  if (length <= 0) return buildStandPartsAlongPath({ ...tier, rows: 0 }, straightPath(0))
  return buildStandPartsAlongPath(tier, straightPath(length))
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

/** The concrete of a rounded corner: the stand swept around a 90° arc centered on the field corner. */
export function buildCornerStandParts(tier: StepTier, segments = CORNER_SEGMENTS): StandParts {
  if (segments < 1) return buildStandPartsAlongPath({ ...tier, rows: 0 }, arcPath(1))
  return buildStandPartsAlongPath(tier, arcPath(segments))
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
  layout: PlanLayout = ROUNDED_LAYOUT,
): StandGeometryData {
  return mergeStandParts(buildSectionStandParts(placement, tier, field, layout))
}

/** The parts (steps, front wall, back wall) of any section, in its local frame. The tier must be resolved. */
export function buildSectionStandParts(
  placement: SectionPlacement,
  tier: StepTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  cut?: StandCut | readonly StandCut[],
): StandParts {
  const path = sectionPlan(placement, layout, field).path
  if (tier.transition) return buildTransitionStandParts(tier.transition, tier.rowDepth, path)
  return buildStandPartsAlongPath(tier, path, cut)
}

/**
 * The concrete of a transition corner (phase 26): like sweepColumns, but the columns change from
 * one point of the path to the next (the ramp between two sides, see transitionCorner.ts). Every
 * point has the same number of columns, so each face is a band of quads from point to point.
 */
export function buildTransitionStandParts(transition: CornerTransition, rowDepth: number, path: PlanPath): StandParts {
  const out = new TriangleBuilder()
  const front = new TriangleBuilder()
  const back = new TriangleBuilder()
  const { slices, point } = transitionFrame(transition, path)
  const columns = slices.map((slice) => sliceColumns(slice, rowDepth))
  const n = columns.length
  if (n < 2 || columns[0].length === 0) return buildParts(out, front, back)
  const at = (i: number, [d, y]: ProfilePoint): Vec3 => {
    const [x, z] = point(d, i)
    return [x, y, z]
  }
  // Direction of the path at point i (for the hint of which way a face looks).
  const along = (i: number, d: number): PlanPoint => {
    const a = point(d, Math.max(0, i - 1))
    const b = point(d, Math.min(n - 1, i + 1))
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    return length > 1e-9 ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [1, 0]
  }
  /** A face between profile points a(i) and b(i), from each point of the path to the next. */
  const band = (target: TriangleBuilder, face: (cols: StandColumn[]) => [ProfilePoint, ProfilePoint], normal: ProfilePoint) => {
    for (let i = 0; i < n - 1; i++) {
      const [a0, b0] = face(columns[i])
      const [a1, b1] = face(columns[i + 1])
      const p = [at(i, a0), at(i + 1, a1), at(i + 1, b1), at(i, b0)]
      const [tx, tz] = along(i, (a0[0] + b0[0]) / 2)
      const hint: Vec3 = [-tz * normal[0], normal[1], tx * normal[0]]
      // The real normal of the (maybe tilted) face, turned to the side the hint says.
      let real = cross(subtract(p[2], p[0]), subtract(p[3], p[1]))
      const size = Math.hypot(...real)
      if (size < 1e-12) continue
      if (dot(real, hint) < 0) real = [-real[0], -real[1], -real[2]]
      real = [real[0] / size, real[1] / size, real[2] / size]
      target.quad(p[0], p[1], p[2], p[3], real)
    }
  }
  const count = columns[0].length
  band(front, (c) => [[c[0].dStart, c[0].bottom], [c[0].dStart, c[0].top]], [-1, 0])
  for (let j = 0; j < count; j++) {
    band(out, (c) => [[c[j].dStart, c[j].top], [c[j].dEnd, c[j].top]], [0, 1])
    band(out, (c) => [[c[j].dStart, c[j].bottom], [c[j].dEnd, c[j].bottom]], [0, -1])
    if (j === count - 1) continue
    band(out, (c) => [[c[j].dEnd, c[j].top], [c[j].dEnd, Math.max(c[j].top, c[j + 1].top)]], [-1, 0])
    band(out, (c) => [[c[j].dEnd, c[j].bottom], [c[j].dEnd, Math.max(c[j].bottom, c[j + 1].bottom)]], [1, 0])
    band(out, (c) => [[c[j].dEnd, Math.min(c[j].bottom, c[j + 1].bottom)], [c[j].dEnd, c[j].bottom]], [-1, 0])
  }
  band(back, (c) => [[c[count - 1].dEnd, c[count - 1].bottom], [c[count - 1].dEnd, c[count - 1].top]], [1, 0])
  // End caps: each column's outline at both ends (they meet the caps of the sides).
  for (const [i, sign] of [[0, -1], [n - 1, 1]] as const) {
    for (const c of columns[i]) {
      if (c.top <= c.bottom || c.dEnd - c.dStart < 1e-9) continue
      const [tx, tz] = along(i, (c.dStart + c.dEnd) / 2)
      const normal: Vec3 = [tx * sign, 0, tz * sign]
      const corners = [at(i, [c.dStart, c.bottom]), at(i, [c.dEnd, c.bottom]), at(i, [c.dEnd, c.top]), at(i, [c.dStart, c.top])]
      out.quad(corners[0], corners[1], corners[2], corners[3], normal)
    }
  }
  return buildParts(out, front, back)
}
