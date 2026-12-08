// "Paredão de camarotes" (phase 26, step 4): a straight, tall wall of boxes stacked in floors,
// right behind the last row of a straight side, where no tier above is built (the stand there has
// few rows; the boxes are the side). Pure functions: no React, no three.js.
//
// Each floor is a band of boxes like the ones between two tiers (boxGeometry.ts): BOX_DEPTH deep,
// BOX_CLEAR_HEIGHT free inside, and a slab of OVERHANG_THICKNESS on top, so floors are
// BOX_MIN_GAP apart. The first floor is at the height of the top row, like the boxes under a tier.
//
//   height
//     ^   ______________   <- top: roof slab
//     |  |glass| floor 3|
//     |  |glass| floor 2|
//     |  |glass| floor 1|  <- floor = top of the stand
//     | /|              |  <- back wall of the boxes, from the ground
//     |/ stand         |
//     +-----------------------> distance from the field line
//          from        to

import { addBoxBand, boxCountAlong, type BoxBuilders, type BoxParts } from './boxGeometry'
import { type MeshData, pathCaps, pathSurface, type PlanPath, TriangleBuilder } from './meshBuilder'
import { isSectionBuilt, type PlanLayout, tierSectionPlan } from './sectionPlan'
import type { PlacementKey, Section, SectionBoxWall, SectionPlacement, StadiumShape, StadiumSpec, Tier } from './spec'
import { BOX_CLEAR_HEIGHT, BOX_DEPTH, BOX_MIN_GAP, type BoxBand, type ResolvedTier, tierAt, tierBackEdge, tierTopHeight } from './tierLayout'

/**
 * Floors of a wall: 1 to 4. The largest real stack found has four levels of suites (Ford Field);
 * three is common (Nissan Stadium). REFERENCIAS.md, section 6 (Paredão de camarotes).
 */
export const BOX_WALL_FLOORS = { min: 1, max: 4 } as const
/** Floors of a new wall: three (REFERENCIAS.md, section 6, Paredão de camarotes). */
export const BOX_WALL_DEFAULT_FLOORS = 3

/** The sides that can have a wall (corners never do). */
const WALL_SIDES: readonly PlacementKey[] = ['north', 'south', 'east', 'west']
/** The four straight sides, as placements (to look for walls). */
export const SIDE_PLACEMENTS: readonly SectionPlacement[] = (['north', 'south', 'east', 'west'] as const).map((side) => ({ kind: 'side', side }))

function keyOf(section: Pick<Section, 'placement'>): PlacementKey {
  return section.placement.kind === 'side' ? section.placement.side : section.placement.corner
}

/** Where a wall is, seen from the side (distances from the field line, heights above the grass). */
export interface BoxWall {
  /** One band per floor, from the bottom up. */
  floors: BoxBand[]
  from: number
  to: number
  /** Height of the top of the roof slab. */
  top: number
}

/** The wall behind a tier as it is at one side (see the header). */
export function boxWallShape(tier: Pick<ResolvedTier, 'setback' | 'rows' | 'rowDepth' | 'baseHeight' | 'riserHeight' | 'topRiserHeight' | 'rake' | 'cValue'>, wall: SectionBoxWall): BoxWall {
  const from = tierBackEdge(tier)
  const to = from + BOX_DEPTH
  const base = tierTopHeight(tier)
  const floors: BoxBand[] = []
  for (let k = 0; k < wall.floors; k++) {
    const floor = base + k * BOX_MIN_GAP
    floors.push({ from, to, floor, ceiling: floor + BOX_CLEAR_HEIGHT, style: wall.style })
  }
  return { floors, from, to, top: base + wall.floors * BOX_MIN_GAP }
}

/** Whether a section's wall is built: a straight side, built, and no tier above it built at that side. */
export function isBoxWallActive(
  tiers: readonly Pick<Tier, 'level' | 'sections'>[],
  tier: Pick<Tier, 'level'>,
  section: Section,
  layout: PlanLayout | StadiumShape,
): boolean {
  if (!section.boxWall || !WALL_SIDES.includes(keyOf(section)) || !isSectionBuilt(section, layout)) return false
  const key = keyOf(section)
  return !tiers.some((other) => other.level > tier.level && other.sections.some((s) => keyOf(s) === key && isSectionBuilt(s, layout)))
}

/**
 * The wall built at a placement, or undefined. `tiers`: the resolved tiers, or the tiers as they are
 * at that placement (tierAt of a tier already there is itself). For the parts around the stand that
 * read the back edge and the top of a side (facade, roof, stairs, masts, light bars, screens): with a
 * wall, the side ends at wall.to and goes up to wall.top.
 */
export function placementBoxWall(
  tiers: readonly ResolvedTier[],
  placement: SectionPlacement,
  layout: PlanLayout | StadiumShape,
): BoxWall | undefined {
  if (placement.kind !== 'side') return undefined
  for (const tier of tiers) {
    const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === placement.side)
    if (section?.boxWall && isBoxWallActive(tiers, tier, section, layout)) return boxWallShape(tierAt(tier, placement), section.boxWall)
  }
  return undefined
}

/** A wall to draw: its section, the tier as it is there, the wall and its plan path. */
export interface PlacedBoxWall {
  sectionId: string
  tierId: string
  placement: Section['placement']
  wall: BoxWall
  path: PlanPath
}

/** Every wall of the stadium that is built. */
export function stadiumBoxWalls(tiers: readonly ResolvedTier[], layout: PlanLayout, field: StadiumSpec['field']): PlacedBoxWall[] {
  const walls: PlacedBoxWall[] = []
  for (const tier of tiers) {
    for (const section of tier.sections) {
      if (!section.boxWall || !isBoxWallActive(tiers, tier, section, layout)) continue
      const here = tierAt(tier, section.placement)
      walls.push({
        sectionId: section.id,
        tierId: tier.id,
        placement: section.placement,
        wall: boxWallShape(here, section.boxWall),
        path: tierSectionPlan(section.placement, here, layout, field).path,
      })
    }
  }
  return walls
}

/** Boxes in a wall: the same count on every floor. */
export function boxWallCount(wall: BoxWall, path: PlanPath): number {
  return wall.floors.length > 0 ? wall.floors.length * boxCountAlong(wall.floors[0], path) : 0
}

/** The meshes of a wall: the boxes, and its outside (back wall and ends, in the club color like the stands). */
export interface BoxWallParts extends BoxParts {
  shell: MeshData
}

/** The wall's meshes (local frame of the section): the floors of boxes, the slabs, the back wall, the ends. */
export function buildBoxWallParts(wall: BoxWall, path: PlanPath): BoxWallParts {
  const out: BoxBuilders = { room: new TriangleBuilder(), glass: new TriangleBuilder(), parapet: new TriangleBuilder() }
  const shell = new TriangleBuilder()
  const { from, to, top } = wall
  wall.floors.forEach((band, k) => {
    // The front of the slab under this floor goes down to the ceiling of the floor below (or the ground).
    addBoxBand(out, band, path, k === 0 ? 0 : wall.floors[k - 1].ceiling)
    // The ceiling of each floor, seen through the glass.
    pathSurface(out.room, path, [from, band.ceiling], [to, band.ceiling], [0, -1])
  })
  const lastCeiling = wall.floors[wall.floors.length - 1]?.ceiling ?? 0
  // Roof slab: its front and its top.
  pathSurface(out.room, path, [from, lastCeiling], [from, top], [-1, 0])
  pathSurface(out.room, path, [from, top], [to, top], [0, 1])
  // Back wall, from the ground (the outside of the stadium on this side).
  pathSurface(shell, path, [to, 0], [to, top], [1, 0])
  // Both ends of the side: one wall from the ground to the top.
  pathCaps(shell, path, [
    [from, 0],
    [to, 0],
    [to, top],
    [from, top],
  ])
  return { room: out.room.build(), glass: out.glass.build(), parapet: out.parapet.build(), shell: shell.build() }
}

/** Boxes in the walls of each tier, by tier id (tiers without a wall are left out). */
export function tierBoxWallCounts(spec: Pick<StadiumSpec, 'field'>, tiers: readonly ResolvedTier[], layout: PlanLayout): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const placed of stadiumBoxWalls(tiers, layout, spec.field)) {
    counts[placed.tierId] = (counts[placed.tierId] ?? 0) + boxWallCount(placed.wall, placed.path)
  }
  return counts
}
