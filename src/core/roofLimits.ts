// How far the points of the roof can go (phase 30, step 2). Pure functions: no React, no three.js.
//
//   span      the roof is held at the back and reaches over the stands; each system has a longest real
//             example (a wheel of cables and an arch are measured whole: diameter, and foot to foot). Beyond it the report warns "never built"; SPAN_LOCK beyond it, locked.
//   steep     the front edge can not climb more than MAX_EDGE_SLOPE between two points
//   clearance the roof keeps ROOF_CLEARANCE over the last row: a point only goes up from there
//   center    the edge stops before the middle of the field
//   shallow   a roof pulled back keeps some depth
//
// Everything is measured on the roof as it is drawn (the same warp, core/roofShape.ts). A roof already
// beyond a limit (an old stadium, or after a change of the structure) still opens and can be moved, but
// never farther beyond it.

import { roofLook } from './catalog/roofs'
import type { RoofSystem } from './catalog/roofTypes'
import type { PlanPath, Vec3 } from './meshBuilder'
import { type RoofSpan, stadiumRoofSpans } from './roofGeometry'
import { defaultRoofPoints, densePath, moveRoofPoint, ROOF_POINT_COUNT, ROOF_POINT_RANGES, type RoofPointKind, type RoofWarp, roofWarper } from './roofShape'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { Roof, RoofPoints, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers } from './tierLayout'

/** Systems measured whole: how far the roof reaches toward the field does not count for them. */
const WHOLE: readonly RoofSystem[] = ['wheel', 'arch']

/** What holds a roof up: its catalogue design or the structure the user added, whichever reaches farther. */
export function roofSystem(roof: Pick<Roof, 'style' | 'design' | 'structure'>): RoofSystem {
  const look = roofLook(roof)
  const own = (typeof look === 'string' ? undefined : look.system) ?? 'none'
  const added = roof.structure ?? 'none'
  return LONGEST_BUILT[own] >= LONGEST_BUILT[added] ? own : added
}

export const isWholeSystem = (system: RoofSystem): boolean => WHOLE.includes(system)

/**
 * Longest real roof of each system, from its support to the front edge (meters). All of them
 * [Caso real], REFERENCIAS.md §5 "Sistemas estruturais e tamanhos reais".
 */
export const LONGEST_BUILT: Record<RoofSystem, number> = {
  /** "Balanço horizontal": 54 m. */
  none: 54,
  /** "Treliça em balanço": 73 m. */
  truss: 73,
  /** "Mastros com cabos": 58 m. */
  masts: 58,
  /** "Retrátil tipo íris": petals of about 67 m. */
  iris: 67,
  /** "Roda de bicicleta": 307 m of diameter. */
  wheel: 307,
  /** "Arco único": 315 m from foot to foot. */
  arch: 315,
}
/**
 * Locked this much beyond the longest real one. Not a norm: REFERENCIAS.md §5 only says "muito acima,
 * bloqueia"; the 25% was chosen with the project owner (2026-12-12).
 */
export const SPAN_LOCK = 1.25
/** Steepest climb of the edge between two points (degrees). Not a norm: chosen with the project owner (2026-12-12). */
export const MAX_EDGE_SLOPE = 30

export type RoofLimit = 'span' | 'steep' | 'clearance' | 'center' | 'shallow' | 'range' | 'already'

/** The longest span of a system before it locks. */
export function lockedSpan(system: RoofSystem = 'none'): number {
  return LONGEST_BUILT[system] * SPAN_LOCK
}

interface Piece {
  span: RoofSpan
  /** The front edge of the plain roof (world), dense enough to follow the points. */
  front: Vec3[]
}

/** What a stadium needs to have its roof measured with any points. Built once per drag. */
export interface RoofMeasure {
  pieces: Piece[]
  warp: (points: RoofPoints) => RoofWarp
  /** Longest reach from the back wall to the front edge (no limit for the systems measured whole). */
  lock: number
  /** The piece of roof nearest to each point. */
  nearest: RoofSpan[]
}

type RoofSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>

const pointAngle = (index: number) => (index * 2 * Math.PI) / ROOF_POINT_COUNT

/** Null when the stadium has no roof. */
export function roofMeasure(spec: RoofSpec): RoofMeasure | null {
  const layout = resolvePlanLayout(spec)
  const pieces = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout).map(({ placement, span }): Piece => {
    const transform = sectionTransform(placement, spec.field)
    const path: PlanPath = densePath(sectionPlan(placement, layout, spec.field).path, span.dBack)
    return { span, front: path(span.dFront).map(([x, z]) => applyTransform(transform, [x, span.heightFront, z])) }
  })
  if (pieces.length === 0) return null
  const system = roofSystem(spec.roof)
  const nearest = Array.from({ length: ROOF_POINT_COUNT }, (_, i) => {
    const [ux, uz] = [Math.cos(pointAngle(i)), Math.sin(pointAngle(i))]
    let best = { near: -Infinity, span: pieces[0].span }
    for (const { span, front } of pieces) {
      for (const [x, , z] of front) {
        const near = (x * ux + z * uz) / Math.max(Math.hypot(x, z), 1e-9)
        if (near > best.near) best = { near, span }
      }
    }
    return best.span
  })
  return { pieces, warp: roofWarper(spec), lock: isWholeSystem(system) ? Infinity : lockedSpan(system), nearest }
}

/** The longest span and the steepest climb of the front edge (degrees) of a roof with these points. */
export function roofExtremes(measure: RoofMeasure, points: RoofPoints): { span: number; slope: number } {
  const warp = measure.warp(points)
  let longest = 0
  let steepest = 0
  for (const { span, front } of measure.pieces) {
    const over = warp.over(span)
    let last: Vec3 | null = null
    for (const p of front) {
      longest = Math.max(longest, span.dBack - over.spanAt(Math.atan2(p[2], p[0])).dFront)
      const now = over.move(p)
      if (last) {
        const run = Math.hypot(now[0] - last[0], now[2] - last[2])
        // Two points at the same place (a corner that starts at the field line) have no slope.
        if (run > 0.05) steepest = Math.max(steepest, Math.abs(now[1] - last[1]) / run)
      }
      last = now
    }
  }
  return { span: longest, slope: (Math.atan(steepest) * 180) / Math.PI }
}

type Breakable = 'span' | 'steep' | 'center' | 'shallow'

/** How far beyond each limit a roof is (0 = inside it). */
function beyond(measure: RoofMeasure, points: RoofPoints): Record<Breakable, number> {
  const { span, slope } = roofExtremes(measure, points)
  const warp = measure.warp(points)
  let center = 0
  let shallow = 0
  measure.nearest.forEach((plain, i) => {
    // The warp itself never goes past these two: what it did not follow is how far beyond the point is.
    const followed = plain.dFront - warp.over(plain).spanAt(pointAngle(i)).dFront
    center = Math.max(center, warp.points.inner[i] - followed)
    shallow = Math.max(shallow, followed - warp.points.inner[i])
  })
  return { span: Math.max(0, span - measure.lock), steep: Math.max(0, slope - MAX_EDGE_SLOPE), center, shallow }
}

const EPSILON = 1e-6

/** Where a point really goes when it is asked to go to `value`, and what stopped it (null: nothing). */
export function limitRoofMove(measure: RoofMeasure, points: RoofPoints, kind: RoofPointKind, index: number, value: number): { value: number; reason: RoofLimit | null } {
  const { min, max, step } = ROOF_POINT_RANGES[kind]
  const start = points[kind][index]
  const asked = Math.min(max, Math.max(min, Math.round(value / step) * step))
  // The controls end here. Down, the height ends at the clearance over the seats.
  const atEnd: RoofLimit | null = value < min - step / 2 ? (kind === 'height' ? 'clearance' : kind === 'outer' ? null : 'range') : value > max + step / 2 ? 'range' : null
  // The eaves hang outside the stands: only the range holds them.
  if (kind === 'outer') return { value: asked, reason: atEnd }

  const before = beyond(measure, points)
  const broken = (to: number): Breakable | null => {
    const after = beyond(measure, moveRoofPoint(points, kind, index, to))
    return (Object.keys(after) as Breakable[]).find((limit) => after[limit] > before[limit] + EPSILON) ?? null
  }
  let stopped = broken(asked)
  if (!stopped) return { value: asked, reason: atEnd }
  // The farthest step that breaks nothing, between where the point is and where it was asked to go.
  const direction = Math.sign(asked - start)
  let good = 0
  let bad = Math.ceil(Math.abs(asked - start) / step)
  while (bad - good > 1) {
    const middle = (good + bad) >> 1
    const limit = broken(start + direction * middle * step)
    if (limit) {
      bad = middle
      stopped = limit
    } else good = middle
  }
  return { value: start + direction * good * step, reason: before[stopped] > EPSILON ? 'already' : stopped }
}

/** One handle of a point: where it is, and how it moves for each meter of its value. */
export interface RoofHandle {
  kind: RoofPointKind
  index: number
  at: Vec3
  direction: Vec3
}

/** The handles of every point: on the front edge, on the edge of the eaves, and over the middle of the roof. */
export function roofHandles(measure: RoofMeasure, points: RoofPoints): RoofHandle[] {
  const warp = measure.warp(points)
  return measure.nearest.flatMap((span, index): RoofHandle[] => {
    const angle = pointAngle(index)
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const over = warp.over(span)
    const radius = over.radius(angle)
    const front = over.move([cos * radius.front, span.heightFront, sin * radius.front])
    const back = over.lift([cos * radius.back, span.heightBack, sin * radius.back])
    const eaves = warp.outer(angle)
    const rise = (span.heightFront - span.heightBack) / (span.dBack - span.dFront)
    return [
      { kind: 'inner', index, at: front, direction: [-cos, rise, -sin] },
      { kind: 'outer', index, at: [back[0] + cos * eaves, back[1], back[2] + sin * eaves], direction: [cos, 0, sin] },
      { kind: 'height', index, at: [(front[0] + back[0]) / 2, (front[1] + back[1]) / 2, (front[2] + back[2]) / 2], direction: [0, 1, 0] },
    ]
  })
}

/** The front edge and the edge of the eaves of a roof with these points, one line per piece (world). */
export function roofEdgeLines(measure: RoofMeasure, points: RoofPoints): Vec3[][] {
  const warp = measure.warp(points)
  return measure.pieces.flatMap(({ span, front }) => {
    const over = warp.over(span)
    const eaves = front.map(([x, , z]): Vec3 => {
      const angle = Math.atan2(z, x)
      const r = over.radius(angle).back + warp.outer(angle)
      return over.lift([Math.cos(angle) * r, span.heightBack, Math.sin(angle) * r])
    })
    return [front.map(over.move), eaves]
  })
}

/**
 * How far along a line (from `at`, in lengths of `direction`) is the place nearest to a ray (the pointer);
 * null when the line points almost straight at the eye, where the pointer says nothing about it.
 */
export function alongLine(at: Vec3, direction: Vec3, origin: Vec3, ray: Vec3): number | null {
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const w: Vec3 = [at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]]
  const [a, b, c] = [dot(direction, direction), dot(direction, ray), dot(ray, ray)]
  const bottom = a * c - b * b
  // sin² of the angle between them: under about 8 degrees the result jumps.
  if (bottom < 0.02 * a * c) return null
  return (b * dot(ray, w) - c * dot(direction, w)) / bottom
}

/** The points of a stadium's roof (the plain ones when nobody touched them). */
export function roofPointsOf(spec: { roof: Pick<Roof, 'points'> }): RoofPoints {
  return spec.roof.points ?? defaultRoofPoints()
}
