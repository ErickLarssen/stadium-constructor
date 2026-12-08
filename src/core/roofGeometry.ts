// The roof: where it goes over each side and corner, and its triangles.
// Pure functions: no React, no three.js.
//
// Each section (side or corner) gets its own piece of roof, sized by the tiers
// that are turned on there (resolved tiers, see tierLayout.ts):
//   - back:  over the back edge of the outermost tier, ROOF_CLEARANCE above its top step,
//            held by a back wall that rises from the top step to the roof
//   - front: full = past the first row of the lowest tier (by ROOF_FRONT_OVERHANG);
//            partial = halfway between that point and the back (covers the back half)
//   - slope: the roof rises slightly toward the field (ROOF_SLOPE_DEGREES)

import {
  type PlanPoint,
  block,
  type MeshData,
  mergeMeshData,
  pathCaps,
  pathSurface,
  type PlanPath,
  pointAtFraction,
  polylineLength,
  type ProfilePoint,
  sweepAlongPath,
  TriangleBuilder,
  type Vec3,
} from './meshBuilder'
import { isSectionBuilt, type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'
import { type Corner, placementKey, type Roof, type RoofStyle, type SectionPlacement, type Side, type StadiumShape, type StadiumSpec, type Tier } from './spec'
import { tierBackEdge, tierTopHeight, tierAt, type ResolvedTier } from './tierLayout'
import { type CornerTransition, transitionFrame } from './transitionCorner'
import { placementBoxWall } from './boxWall'

/** Free height between the top step and the roof, at the back. */
export const ROOF_CLEARANCE = 3.5
/** Thickness of the roof slab. */
export const ROOF_THICKNESS = 0.6
/** How much the roof rises toward the field. */
export const ROOF_SLOPE_DEGREES = 5
/** How far a full roof reaches past the first row, toward the field. */
export const ROOF_FRONT_OVERHANG = 1.5
/** Share of the stand depth covered by a partial roof (from the back). */
export const PARTIAL_ROOF_FRACTION = 0.5
/** Thickness of the back wall that holds the roof. */
export const BACK_WALL_THICKNESS = 0.3

const SIDES: Side[] = ['north', 'south', 'east', 'west']
const CORNERS: Corner[] = ['ne', 'nw', 'se', 'sw']
/** Every place a section can be: 4 sides and 4 corners. */
export const ALL_PLACEMENTS: SectionPlacement[] = [
  ...SIDES.map((side) => ({ kind: 'side' as const, side })),
  ...CORNERS.map((corner) => ({ kind: 'corner' as const, corner })),
]

/** Where one piece of roof goes, seen from the side (distances from the field line). */
export interface RoofSpan {
  /** Front and back edge of the roof. */
  dFront: number
  dBack: number
  /** Height of the roof's underside at the front and at the back. */
  heightFront: number
  heightBack: number
  /** Height of the top step under the back of the roof (where the back wall starts). */
  standTop: number
  /**
   * Phase 26, a corner ramp between two different sides: the roof goes from the first side's span to
   * the second's (built by buildRampRoofParts). The numbers above are then the extremes of the two
   * (front-most front, back-most back, highest heights), for the things that read one span.
   */
  ramp?: { from: RoofSpan; to: RoofSpan; transition: CornerTransition }
}

function samePlacement(a: SectionPlacement, b: SectionPlacement): boolean {
  return a.kind === 'side' ? b.kind === 'side' && a.side === b.side : b.kind === 'corner' && a.corner === b.corner
}

/**
 * The tiers whose rows the front of the roof reaches: the `reach` top tiers of the stadium
 * among `covered` (or all of them without `reach`). If none of those top tiers is built here,
 * the outermost tier of the section (the roof always starts at its back).
 */
function reachedTiers(tiers: readonly Tier[], covered: readonly Tier[], reach: number | undefined): readonly Tier[] {
  if (reach === undefined) return covered
  const top = Math.max(...tiers.map((tier) => tier.level))
  const reached = covered.filter((tier) => tier.level > top - reach)
  if (reached.length > 0) return reached
  const back = Math.max(...covered.map(tierBackEdge))
  return covered.filter((tier) => tierBackEdge(tier) === back)
}

/**
 * The roof over one section, or null if there is none
 * (no roof chosen, or no tier turned on in that section).
 * `tiers` must be RESOLVED (absolute setback and baseHeight).
 * `reach`: how many tiers, from the top, the roof reaches (roof per tier); without it, all of them.
 */
export function roofSpan(
  tiers: readonly Tier[],
  placement: SectionPlacement,
  coverage: Roof['coverage'],
  shape: StadiumShape | PlanLayout = 'rounded',
  reach?: number,
): RoofSpan | null {
  if (coverage === 'none') return null
  // Phase 26: each tier as it is at this placement (a side can have its own rows, rake, setback).
  const here = tiers.map((tier) => tierAt(tier, placement))
  const ramp = here.find((tier) => (tier as ResolvedTier).transition)
  const transition = ramp && (ramp as ResolvedTier).transition
  if (!transition) return roofSpanOf(here, placement, coverage, shape, reach)
  // A corner ramp: one span with the tiers as they are at each end.
  const end = (side: 'from' | 'to') => here.map((tier) => (tier as ResolvedTier).transition?.[side] ?? tier) as Tier[]
  const from = roofSpanOf(end('from'), placement, coverage, shape, reach)
  const to = roofSpanOf(end('to'), placement, coverage, shape, reach)
  if (!from || !to) return from ?? to
  return {
    dFront: Math.min(from.dFront, to.dFront),
    dBack: Math.max(from.dBack, to.dBack),
    heightFront: Math.max(from.heightFront, to.heightFront),
    heightBack: Math.max(from.heightBack, to.heightBack),
    standTop: Math.max(from.standTop, to.standTop),
    ramp: { from, to, transition },
  }
}

/** roofSpan for tiers already as they are at the placement. */
function roofSpanOf(
  tiers: readonly Tier[],
  placement: SectionPlacement,
  coverage: Roof['coverage'],
  shape: StadiumShape | PlanLayout,
  reach: number | undefined,
): RoofSpan | null {
  const covered = tiers.filter((tier) =>
    tier.sections.some((section) => isSectionBuilt(section, shape) && samePlacement(section.placement, placement)),
  )
  if (covered.length === 0) return null

  // A "paredão de camarotes" (phase 26) is the back of its side: the roof starts on top of it.
  const wall = placementBoxWall(tiers as ResolvedTier[], placement, shape)
  const dBack = Math.max(...covered.map(tierBackEdge), wall?.to ?? 0)
  const standTop = Math.max(...covered.map(tierTopHeight), wall?.top ?? 0)
  // "Full" goes past the first row of the tiers it reaches; "partial" covers the back half of them.
  const front = reachedTiers(tiers, covered, reach)
  const fullFront = Math.max(0, Math.min(...front.map((tier) => tier.setback)) - ROOF_FRONT_OVERHANG)
  const dFront = coverage === 'full' ? fullFront : dBack - (dBack - fullFront) * PARTIAL_ROOF_FRACTION
  const heightBack = standTop + ROOF_CLEARANCE
  const heightFront = heightBack + (dBack - dFront) * Math.tan((ROOF_SLOPE_DEGREES * Math.PI) / 180)
  return { dFront, dBack, heightFront, heightBack, standTop }
}

/** Roof styles (phase 12): thickness of the roof surface of each style. */
export const ROOF_STYLE_THICKNESS: Record<RoofStyle, number> = {
  flat: ROOF_THICKNESS,
  metal: 0.15,
  arch: 0.35,
  membrane: 0,
}
/** Arch: how much the middle rises above the straight line, as a share of the depth (at most ARCH_MAX_RISE). */
export const ARCH_RISE_FRACTION = 0.12
export const ARCH_MAX_RISE = 6
export const ARCH_SEGMENTS = 12
/** Metal: depth of the folded edge (fascia) at the front. */
export const FASCIA_DEPTH = 0.6
/** Membrane: distance between two steel ribs, and how low the fabric dips between them at the front. */
export const MEMBRANE_BAY = 8
export const MEMBRANE_MAX_SAG = 1.2
/** Membrane ribs: width and height of the steel beam. */
export const RIB_WIDTH = 0.3
export const RIB_HEIGHT = 0.4

/**
 * The underside of a roof piece seen from the side, from the front edge to the back (over the
 * back wall). Straight for every style except the arch, which bulges up in the middle.
 */
export function roofUnderside(span: RoofSpan, style: RoofStyle): ProfilePoint[] {
  const back = span.dBack + BACK_WALL_THICKNESS
  if (style !== 'arch') {
    return [
      [span.dFront, span.heightFront],
      [back, span.heightBack],
    ]
  }
  const rise = Math.min(ARCH_MAX_RISE, (back - span.dFront) * ARCH_RISE_FRACTION)
  const points: ProfilePoint[] = []
  for (let k = 0; k <= ARCH_SEGMENTS; k++) {
    const t = k / ARCH_SEGMENTS
    points.push([
      span.dFront + (back - span.dFront) * t,
      span.heightFront + (span.heightBack - span.heightFront) * t + rise * 4 * t * (1 - t),
    ])
  }
  return points
}

/** The highest point of a roof piece (for the camera framing). */
/** Height of the TOP of the roof at a distance d from the field line (clamped to the roof). */
export function roofTopAt(span: RoofSpan, style: RoofStyle, d: number): number {
  const line = roofUnderside(span, style)
  const thickness = ROOF_STYLE_THICKNESS[style]
  if (d <= line[0][0]) return line[0][1] + thickness
  for (let i = 1; i < line.length; i++) {
    const [d0, y0] = line[i - 1]
    const [d1, y1] = line[i]
    if (d <= d1) return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0) + thickness
  }
  return line[line.length - 1][1] + thickness
}

/** Metal: distance between two ribs of the corrugated sheet (painted, not modeled). */
export const METAL_RIB_PERIOD = 0.6

/**
 * Texture coordinates for the corrugated look of the metal roof: u = distance ALONG the roof
 * edge (in METAL_RIB_PERIOD units), so the ribs run from the front of the roof to the back,
 * also around curved corners. Every vertex is measured at its closest point of `edge`.
 */
export function alongEdgeUVs(positions: Float32Array, edge: readonly PlanPoint[], period = METAL_RIB_PERIOD): Float32Array {
  const starts: number[] = [0]
  for (let i = 1; i < edge.length; i++) {
    starts.push(starts[i - 1] + Math.hypot(edge[i][0] - edge[i - 1][0], edge[i][1] - edge[i - 1][1]))
  }
  const uvs = new Float32Array((positions.length / 3) * 2)
  for (let v = 0; v < positions.length / 3; v++) {
    const x = positions[v * 3]
    const z = positions[v * 3 + 2]
    let best = Infinity
    let along = 0
    for (let i = 1; i < edge.length; i++) {
      const [ax, az] = edge[i - 1]
      const dx = edge[i][0] - ax
      const dz = edge[i][1] - az
      const size = dx * dx + dz * dz
      const t = size > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / size)) : 0
      const distance = (ax + t * dx - x) ** 2 + (az + t * dz - z) ** 2
      if (distance < best) {
        best = distance
        along = starts[i - 1] + t * Math.sqrt(size)
      }
    }
    uvs[v * 2] = along / period
    uvs[v * 2 + 1] = 0.5
  }
  return uvs
}

export function roofTopHeight(span: RoofSpan, style: RoofStyle = 'flat'): number {
  const thickness = style === 'membrane' ? RIB_HEIGHT : ROOF_STYLE_THICKNESS[style]
  return Math.max(...roofUnderside(span, style).map((p) => p[1])) + thickness
}

/**
 * A band of roof `thickness` thick over the `lower` line (points from front to back), swept along
 * the plan path: top, bottom, front and back faces, and the ends of the section (one convex
 * piece per segment, so curved bands are closed correctly too).
 */
function sweepBand(out: TriangleBuilder, path: PlanPath, lower: ProfilePoint[], thickness: number) {
  const up = (p: ProfilePoint): ProfilePoint => [p[0], p[1] + thickness]
  for (let i = 0; i < lower.length - 1; i++) {
    const a = lower[i]
    const b = lower[i + 1]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const normal: ProfilePoint = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
    pathSurface(out, path, up(a), up(b), normal)
    pathSurface(out, path, a, b, [-normal[0], -normal[1]])
    pathCaps(out, path, [a, b, up(b), up(a)])
  }
  const first = lower[0]
  const last = lower[lower.length - 1]
  pathSurface(out, path, first, up(first), [-1, 0])
  pathSurface(out, path, last, up(last), [1, 0])
}

/**
 * Membrane: fabric stretched between steel ribs (one every MEMBRANE_BAY along the front edge).
 * Between two ribs the fabric dips down, more toward the front (a scalloped front edge), and lies
 * flat against the back wall. Drawn with both faces, so it is seen from above and from below.
 */
function buildMembrane(fabric: TriangleBuilder, frame: TriangleBuilder, span: RoofSpan, path: PlanPath) {
  const back = span.dBack + BACK_WALL_THICKNESS
  const depth = back - span.dFront
  const line = (d: number) => span.heightFront + ((span.heightBack - span.heightFront) * (d - span.dFront)) / depth
  const bays = Math.max(1, Math.round(polylineLength(path(span.dFront)) / MEMBRANE_BAY))
  const sag = Math.min(MEMBRANE_MAX_SAG, depth * 0.08)
  const along = bays * 6
  const across = 8
  const vertex = (i: number, j: number): Vec3 => {
    const f = i / along
    const d = back - (depth * j) / across // j = 0 at the back, j = across at the front
    const { point } = pointAtFraction(path(d), f)
    const frontness = Math.sin(((Math.PI / 2) * j) / across)
    const dip = sag * frontness * Math.sin(Math.PI * f * bays) ** 2
    return [point[0], line(d) - dip, point[1]]
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const p0 = vertex(i, j)
      const p1 = vertex(i + 1, j)
      const p2 = vertex(i + 1, j + 1)
      const p3 = vertex(i, j + 1)
      // Normal of the cell, turned to point up for the top face.
      const u = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]
      const v = [p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]]
      let n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const size = Math.hypot(n[0], n[1], n[2]) || 1
      n = [n[0] / size, n[1] / size, n[2] / size]
      if (n[1] < 0) n = [-n[0], -n[1], -n[2]]
      fabric.quad(p0, p1, p2, p3, n)
      fabric.quad(p0, p1, p2, p3, [-n[0], -n[1], -n[2]])
    }
  }
  // Steel ribs: a beam on top of the fabric at every rib, from the front to the back wall.
  const half = RIB_WIDTH / 2
  for (let k = 0; k <= bays; k++) {
    const f = k / bays
    const at = (d: number, side: number, y: number): Vec3 => {
      const { point, direction } = pointAtFraction(path(d), f)
      return [point[0] + direction[0] * half * side, y, point[1] + direction[1] * half * side]
    }
    const front = span.dFront
    block(frame, [
      at(front, -1, line(front)),
      at(front, 1, line(front)),
      at(back, 1, line(back)),
      at(back, -1, line(back)),
      at(front, -1, line(front) + RIB_HEIGHT),
      at(front, 1, line(front) + RIB_HEIGHT),
      at(back, 1, line(back) + RIB_HEIGHT),
      at(back, -1, line(back) + RIB_HEIGHT),
    ])
  }
}

/** The two side-view outlines of a roof piece: the tilted slab and the back wall. */
export function roofProfiles(span: RoofSpan): { slab: ProfilePoint[]; backWall: ProfilePoint[] } {
  const back = span.dBack + BACK_WALL_THICKNESS
  const slab: ProfilePoint[] = [
    [span.dFront, span.heightFront],
    [back, span.heightBack],
    [back, span.heightBack + ROOF_THICKNESS],
    [span.dFront, span.heightFront + ROOF_THICKNESS],
  ]
  const backWall: ProfilePoint[] = [
    [span.dBack, span.standTop],
    [back, span.standTop],
    [back, span.heightBack],
    [span.dBack, span.heightBack],
  ]
  return { slab, backWall }
}

/**
 * A roof piece split by color: the roof surface (roof color and material), the back wall
 * (club primary color) and the steel frame (membrane ribs; empty for the other styles).
 */
export interface RoofParts {
  slab: MeshData
  backWall: MeshData
  frame: MeshData
  /** Metal only: texture coordinates of the slab for the painted ribs (alongEdgeUVs). */
  slabUVs?: Float32Array
}

/** Triangles of one roof piece, by part, in the section's local frame (see standGeometry.ts). */
export function buildSectionRoofParts(
  placement: SectionPlacement,
  span: RoofSpan,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  style: RoofStyle = 'flat',
): RoofParts {
  // The roof follows the same plan as the stands under it.
  const path = sectionPlan(placement, layout, field).path
  if (span.ramp) return buildRampRoofParts(span.ramp, path, style)
  const slab = new TriangleBuilder()
  const frame = new TriangleBuilder()
  const backWall = new TriangleBuilder()
  sweepAlongPath(backWall, roofProfiles(span).backWall, path)
  if (style === 'membrane') {
    buildMembrane(slab, frame, span, path)
  } else {
    sweepBand(slab, path, roofUnderside(span, style), ROOF_STYLE_THICKNESS[style])
    if (style === 'metal') {
      // Folded edge at the front, like the gutter of a metal roof.
      sweepAlongPath(slab, [
        [span.dFront, span.heightFront - FASCIA_DEPTH],
        [span.dFront + 0.25, span.heightFront - FASCIA_DEPTH],
        [span.dFront + 0.25, span.heightFront],
        [span.dFront, span.heightFront],
      ], path)
    }
  }
  const built = slab.build()
  const slabUVs = style === 'metal' ? alongEdgeUVs(built.positions, path(span.dFront)) : undefined
  return { slab: built, backWall: backWall.build(), frame: frame.build(), ...(slabUVs ? { slabUVs } : {}) }
}

/** Triangles of one roof piece as one mesh. */
export function buildSectionRoofGeometry(
  placement: SectionPlacement,
  span: RoofSpan,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  style: RoofStyle = 'flat',
): MeshData {
  const parts = buildSectionRoofParts(placement, span, field, layout, style)
  return mergeMeshData([parts.slab, parts.backWall, parts.frame])
}

/** The roof choices: the whole-stadium coverage and the sections with their own. */
export type RoofChoice = Pick<Roof, 'coverage' | 'sectionCoverage' | 'reach'>

/** The coverage of one section: its own choice, or the whole-stadium one. */
export function sectionRoofCoverage(roof: RoofChoice, placement: SectionPlacement): Roof['coverage'] {
  return roof.sectionCoverage?.[placementKey(placement)] ?? roof.coverage
}

/**
 * Every roof piece of the stadium: one per section that has stands under it and a roof.
 * `roof` is either one coverage for every section, or the roof choices (with per-section ones).
 */
export function stadiumRoofSpans(
  tiers: readonly Tier[],
  roof: Roof['coverage'] | RoofChoice,
  shape: StadiumShape | PlanLayout = 'rounded',
): { placement: SectionPlacement; span: RoofSpan }[] {
  const choice: RoofChoice = typeof roof === 'string' ? { coverage: roof } : roof
  return ALL_PLACEMENTS.flatMap((placement) => {
    const span = roofSpan(tiers, placement, sectionRoofCoverage(choice, placement), shape, choice.reach)
    return span ? [{ placement, span }] : []
  })
}

/** A span between two spans (w = 0: a, w = 1: b). */
function lerpSpan(a: RoofSpan, b: RoofSpan, w: number): RoofSpan {
  const mix = (x: number, y: number) => x + (y - x) * w
  return {
    dFront: mix(a.dFront, b.dFront),
    dBack: mix(a.dBack, b.dBack),
    heightFront: mix(a.heightFront, b.heightFront),
    heightBack: mix(a.heightBack, b.heightBack),
    standTop: mix(a.standTop, b.standTop),
  }
}

/**
 * The roof of a corner ramp (phase 26): at every point of the corner the span is a mix of the two
 * sides' spans, with the same weights as the steps under it, so it meets both side roofs exactly.
 * Every piece is a profile that changes along the path (sweepRampProfile). The steel structure and the
 * retractable roof still use one span (the extremes): see RoofSpan.ramp.
 */
function buildRampRoofParts(ramp: NonNullable<RoofSpan['ramp']>, path: PlanPath, style: RoofStyle): RoofParts {
  const frame = transitionFrame(ramp.transition, path)
  const n = frame.weights.length
  const spans = frame.weights.map((w) => lerpSpan(ramp.from, ramp.to, w))
  const slab = new TriangleBuilder()
  const frameOut = new TriangleBuilder()
  const backWall = new TriangleBuilder()
  const at = (i: number, [d, y]: ProfilePoint): Vec3 => {
    const [x, z] = frame.point(d, i)
    return [x, y, z]
  }
  /** A closed profile (one per point of the path) swept from point to point, with both ends closed. */
  const sweep = (out: TriangleBuilder, profileOf: (span: RoofSpan) => ProfilePoint[]) => {
    const profiles = spans.map(profileOf)
    const m = profiles[0].length
    const centroid = (i: number) => {
      const c = profiles[i].reduce((sum, q) => [sum[0] + q[0] / m, sum[1] + q[1] / m], [0, 0])
      return at(i, [c[0], c[1]])
    }
    for (let i = 0; i < n - 1; i++) {
      const center = centroid(i)
      for (let k = 0; k < m; k++) {
        const a = profiles[i][k]
        const b = profiles[i][(k + 1) % m]
        const a1 = profiles[i + 1][k]
        const b1 = profiles[i + 1][(k + 1) % m]
        const quad = [at(i, a), at(i + 1, a1), at(i + 1, b1), at(i, b)]
        let normal = cross(sub(quad[2], quad[0]), sub(quad[3], quad[1]))
        const size = Math.hypot(...normal)
        if (size < 1e-12) continue
        const middle = sub(quad[0], center)
        if (normal[0] * middle[0] + normal[1] * middle[1] + normal[2] * middle[2] < 0) normal = [-normal[0], -normal[1], -normal[2]]
        out.quad(quad[0], quad[1], quad[2], quad[3], [normal[0] / size, normal[1] / size, normal[2] / size])
      }
    }
    // End caps (the profiles are convex), facing back along the path at the start and forward at the end.
    for (const [i, j] of [[0, 1], [n - 1, n - 2]] as const) {
      // Away from the next point inward: back along the path at the start, forward at the end.
      const c = centroid(i)
      const o = centroid(j)
      const outward: Vec3 = [c[0] - o[0], 0, c[2] - o[2]]
      const points = profiles[i].map((q) => at(i, q))
      for (let k = 1; k < points.length - 1; k++) out.triangle(points[0], points[k], points[k + 1], outward)
    }
  }
  sweep(backWall, (span) => roofProfiles(span).backWall)
  if (style === 'membrane') {
    // Plain (unscalloped) fabric and ribs follow the ramp spans: a band like the flat roof.
    sweep(slab, (span) => roofProfiles(span).slab)
  } else {
    const thickness = ROOF_STYLE_THICKNESS[style]
    const segments = roofUnderside(spans[0], style).length - 1
    for (let k = 0; k < segments; k++) {
      sweep(slab, (span) => {
        const line = roofUnderside(span, style)
        const [a, b] = [line[k], line[k + 1]]
        return [a, b, [b[0], b[1] + thickness], [a[0], a[1] + thickness]]
      })
    }
    if (style === 'metal') {
      sweep(slab, (span) => [
        [span.dFront, span.heightFront - FASCIA_DEPTH],
        [span.dFront + 0.25, span.heightFront - FASCIA_DEPTH],
        [span.dFront + 0.25, span.heightFront],
        [span.dFront, span.heightFront],
      ])
    }
  }
  const built = slab.build()
  const front = frame.weights.map((_, i) => frame.point(spans[i].dFront, i))
  const slabUVs = style === 'metal' ? alongEdgeUVs(built.positions, front) : undefined
  return { slab: built, backWall: backWall.build(), frame: frameOut.build(), ...(slabUVs ? { slabUVs } : {}) }
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
