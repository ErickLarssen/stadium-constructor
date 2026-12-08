// Boxes (camarotes, phase 11): a band of glazed rooms in the gap between an upper tier
// and the tier below, right behind the last row of the tier below.
// Pure functions: no React, no three.js.
//
// The upper tier makes room for them (see cutBoxBand in standGeometry.ts): its concrete
// stops at the box ceiling, and its wall at band.to is the back wall of the rooms.
// This file draws the rest, swept along the section plan like the stands:
//   room    = floor, the wall under the floor facing the field, the side walls at the ends
//             of the section and the dividers between boxes (one every BOX_WIDTH)
//   glass   = the glass front, from the floor to the ceiling
//   parapet = only "balcony": the low wall at the front of the balcony
//
// Styles (where the glass is, measured from the front of the band):
//   glass    = 0.1 m: continuous glass facade
//   balcony  = 1.5 m: a balcony in front, with a 1.1 m parapet
//   recessed = 2.5 m: glass set deep back, shaded by the concrete above

import {
  block,
  type MeshData,
  pathCaps,
  pathSurface,
  type PlanPath,
  type PlanPoint,
  pointAtFraction,
  polylineLength,
  TriangleBuilder,
  type Vec3,
} from './meshBuilder'
import { type PlanLayout, ROUNDED_LAYOUT, isSectionBuilt, sectionPlan, tierSectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier, TierBoxes } from './spec'
import type { StepTier } from './standGeometry'
import { type BoxBand, type ResolvedTier, resolveTiers, tierAt } from './tierLayout'

/** Width of one box along the band (a typical stadium box for about 12 people). */
export const BOX_WIDTH = 4
/** Thickness of the wall between two boxes. */
export const BOX_DIVIDER_THICKNESS = 0.2
/** Height of the balcony parapet (a safe railing height). */
export const PARAPET_HEIGHT = 1.1
export const PARAPET_THICKNESS = 0.15

/** How far behind the front of the band the glass is, per style. */
export const GLASS_INSET: Record<BoxBand['style'], number> = {
  glass: 0.1,
  balcony: 1.5,
  recessed: 2.5,
}

/** Whether a section gets boxes: "sides" = only the touchline sides (east and west). */
export function boxesInPlacement(boxes: TierBoxes, placement: SectionPlacement): boolean {
  if (boxes.placement === 'all') return true
  return placement.kind === 'side' && (placement.side === 'east' || placement.side === 'west')
}

/** Distance of the glass from the field line. */
export function glassDistance(band: BoxBand): number {
  return Math.min(band.from + GLASS_INSET[band.style], band.to - 1)
}

/** How many boxes fit along the glass of a section (whole boxes only). */
export function boxCountAlong(band: BoxBand, path: PlanPath): number {
  return Math.floor(polylineLength(path(glassDistance(band))) / BOX_WIDTH + 1e-9)
}

/** Positions of the walls between boxes, as fractions (0..1) of the glass length; boxes are centered. */
function dividerFractions(band: BoxBand, path: PlanPath): number[] {
  const length = polylineLength(path(glassDistance(band)))
  const count = boxCountAlong(band, path)
  if (count === 0 || length === 0) return []
  const start = (length - count * BOX_WIDTH) / 2
  // The two outer ends of a full band are closed by the section's side walls (pathCaps);
  // only add walls at the ends when the boxes do not reach them.
  const fractions: number[] = []
  for (let k = 0; k <= count; k++) {
    const s = start + k * BOX_WIDTH
    if (s > 0.05 && s < length - 0.05) fractions.push(s / length)
  }
  return fractions
}

export interface BoxParts {
  room: MeshData
  glass: MeshData
  parapet: MeshData
}

/** The boxes of one section, swept along its plan path (local frame of the section). */
export function buildBoxParts(band: BoxBand, path: PlanPath): BoxParts {
  const room = new TriangleBuilder()
  const glass = new TriangleBuilder()
  const parapet = new TriangleBuilder()
  addBoxBand({ room, glass, parapet }, band, path, 0)
  // Side walls where the section ends (from the ground to the ceiling).
  pathCaps(room, path, [
    [band.from, 0],
    [band.to, 0],
    [band.to, band.ceiling],
    [band.from, band.ceiling],
  ])
  return { room: room.build(), glass: glass.build(), parapet: parapet.build() }
}

/** Builders for the three parts of boxes. */
export interface BoxBuilders {
  room: TriangleBuilder
  glass: TriangleBuilder
  parapet: TriangleBuilder
}

/**
 * One band of boxes, without the side walls at the ends of the section: floor, the wall under the
 * floor facing the field (from `base` up: the ground, or the floor below in a stacked wall), glass,
 * dividers and, for a balcony, the parapet.
 */
export function addBoxBand(out: BoxBuilders, band: BoxBand, path: PlanPath, base: number) {
  const { room, glass, parapet } = out
  const glassAt = glassDistance(band)

  // Floor of the boxes (and of the balcony in front of them).
  pathSurface(room, path, [band.from, band.floor], [band.to, band.floor], [0, 1])
  // Wall under the floor, facing the field (seen when the upper tier is set back).
  if (band.floor > base) pathSurface(room, path, [band.from, base], [band.from, band.floor], [-1, 0])
  // Glass front.
  pathSurface(glass, path, [glassAt, band.floor], [glassAt, band.ceiling], [-1, 0])

  // Walls between boxes: from the front (balcony: dividing the balconies too) to the back.
  const dividerFrom = band.style === 'balcony' ? band.from : glassAt
  const inner = path(dividerFrom)
  const outer = path(band.to)
  const half = BOX_DIVIDER_THICKNESS / 2
  for (const fraction of dividerFractions(band, path)) {
    const a = pointAtFraction(inner, fraction)
    const b = pointAtFraction(outer, fraction)
    const corner = (p: PlanPoint, dir: PlanPoint, side: number, y: number): Vec3 => [p[0] + dir[0] * half * side, y, p[1] + dir[1] * half * side]
    block(room, [
      corner(a.point, a.direction, -1, band.floor),
      corner(a.point, a.direction, 1, band.floor),
      corner(b.point, b.direction, 1, band.floor),
      corner(b.point, b.direction, -1, band.floor),
      corner(a.point, a.direction, -1, band.ceiling),
      corner(a.point, a.direction, 1, band.ceiling),
      corner(b.point, b.direction, 1, band.ceiling),
      corner(b.point, b.direction, -1, band.ceiling),
    ])
  }

  if (band.style === 'balcony') {
    // Low wall at the front of the balcony: front, top and back faces.
    const top = band.floor + PARAPET_HEIGHT
    const back = band.from + PARAPET_THICKNESS
    pathSurface(parapet, path, [band.from, band.floor], [band.from, top], [-1, 0])
    pathSurface(parapet, path, [band.from, top], [back, top], [0, 1])
    pathSurface(parapet, path, [back, band.floor], [back, top], [1, 0])
  }
}

/** The boxes of any section, in its local frame. */
export function buildSectionBoxParts(
  placement: SectionPlacement,
  band: BoxBand,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  /** The tier as it is at this section: a corner ramp (phase 26) moves the boxes onto it. */
  tier?: StepTier,
): BoxParts {
  return buildBoxParts(band, (tier ? tierSectionPlan(placement, tier, layout, field) : sectionPlan(placement, layout, field)).path)
}

/**
 * Ids of the sections (of upper tiers) that get boxes: the tier has a box band, the section
 * is built and chosen by the placement, and the tier below is built at the same place
 * (the boxes sit right behind its last row).
 */
export function boxSectionIds(tiers: readonly ResolvedTier[], layout: PlanLayout): Set<string> {
  const ids = new Set<string>()
  tiers.forEach((tier, index) => {
    const below = tiers[index - 1]
    if (!tier.boxBand || !tier.boxes || !below) return
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout) || !boxesInPlacement(tier.boxes, section.placement)) continue
      const same = (s: Tier['sections'][number]) => JSON.stringify(s.placement) === JSON.stringify(section.placement)
      if (below.sections.some((s) => same(s) && isSectionBuilt(s, layout))) ids.add(section.id)
    }
  })
  return ids
}

/** Number of boxes in each tier, by tier id (tiers without boxes are left out). */
export function tierBoxCounts(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>, layout: PlanLayout): Record<string, number> {
  const tiers = resolveTiers(spec.tiers)
  const ids = boxSectionIds(tiers, layout)
  const counts: Record<string, number> = {}
  for (const tier of tiers) {
    if (!tier.boxBand) continue
    for (const section of tier.sections) {
      if (!ids.has(section.id)) continue
      const path = tierSectionPlan(section.placement, tierAt(tier, section.placement), layout, spec.field).path
      const band = tierAt(tier, section.placement).boxBand
      if (band) counts[tier.id] = (counts[tier.id] ?? 0) + boxCountAlong(band, path)
    }
  }
  return counts
}
