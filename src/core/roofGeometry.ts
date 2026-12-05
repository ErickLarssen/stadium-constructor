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

import { type MeshData, mergeMeshData, type ProfilePoint, sweepAlongPath, TriangleBuilder } from './meshBuilder'
import { isSectionBuilt, type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'
import { type Corner, placementKey, type Roof, type SectionPlacement, type Side, type StadiumShape, type StadiumSpec, type Tier } from './spec'
import { tierBackEdge, tierTopHeight } from './tierLayout'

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
}

function samePlacement(a: SectionPlacement, b: SectionPlacement): boolean {
  return a.kind === 'side' ? b.kind === 'side' && a.side === b.side : b.kind === 'corner' && a.corner === b.corner
}

/**
 * The roof over one section, or null if there is none
 * (no roof chosen, or no tier turned on in that section).
 * `tiers` must be RESOLVED (absolute setback and baseHeight).
 */
export function roofSpan(
  tiers: readonly Tier[],
  placement: SectionPlacement,
  coverage: Roof['coverage'],
  shape: StadiumShape | PlanLayout = 'rounded',
): RoofSpan | null {
  if (coverage === 'none') return null
  const covered = tiers.filter((tier) =>
    tier.sections.some((section) => isSectionBuilt(section, shape) && samePlacement(section.placement, placement)),
  )
  if (covered.length === 0) return null

  const dBack = Math.max(...covered.map(tierBackEdge))
  const standTop = Math.max(...covered.map(tierTopHeight))
  const fullFront = Math.max(0, Math.min(...covered.map((tier) => tier.setback)) - ROOF_FRONT_OVERHANG)
  const dFront = coverage === 'full' ? fullFront : dBack - (dBack - fullFront) * PARTIAL_ROOF_FRACTION
  const heightBack = standTop + ROOF_CLEARANCE
  const heightFront = heightBack + (dBack - dFront) * Math.tan((ROOF_SLOPE_DEGREES * Math.PI) / 180)
  return { dFront, dBack, heightFront, heightBack, standTop }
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

/** A roof piece split by color: the slab (roof color) and the back wall (club primary color). */
export interface RoofParts {
  slab: MeshData
  backWall: MeshData
}

/** Triangles of one roof piece, by part, in the section's local frame (see standGeometry.ts). */
export function buildSectionRoofParts(
  placement: SectionPlacement,
  span: RoofSpan,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
): RoofParts {
  // The roof follows the same plan as the stands under it.
  const path = sectionPlan(placement, layout, field).path
  const build = (profile: ProfilePoint[]) => {
    const out = new TriangleBuilder()
    sweepAlongPath(out, profile, path)
    return out.build()
  }
  const profiles = roofProfiles(span)
  return { slab: build(profiles.slab), backWall: build(profiles.backWall) }
}

/** Triangles of one roof piece as one mesh. */
export function buildSectionRoofGeometry(
  placement: SectionPlacement,
  span: RoofSpan,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
): MeshData {
  const parts = buildSectionRoofParts(placement, span, field, layout)
  return mergeMeshData([parts.slab, parts.backWall])
}

/** The roof choices: the whole-stadium coverage and the sections with their own. */
export type RoofChoice = Pick<Roof, 'coverage' | 'sectionCoverage'>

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
    const span = roofSpan(tiers, placement, sectionRoofCoverage(choice, placement), shape)
    return span ? [{ placement, span }] : []
  })
}
