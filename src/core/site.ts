// The lot (phase 32, step 1): a rectangle of ground, lined up with the field, that the stadium must fit
// in. Everything that stands on the ground or hangs over it counts: stands and facade, roof eaves, mast
// stays, outside ramps, structural towers, arches and the rails of a retractable roof. Pure functions.

import { facadeDepth, facadeProfile, STYLE_OFFSET } from './catalog/facadeDepth'
import { buildRoofCrown } from './catalog/roofCrown'
import { roofLook } from './catalog/roofs'
import { skinRuns } from './catalog/skinRun'
import { profileDepth } from './catalog/wallProfile'
import { facadeSkin } from './facadeSkin'
import type { FeasibilityResult } from './feasibility'
import { buildRetractableRoof } from './retractableRoof'
import { BACK_WALL_THICKNESS, stadiumRoofSpans } from './roofGeometry'
import { roofWarp } from './roofShape'
import { BACKSTAY_LENGTH, MAST_OFFSET } from './roofStructure'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { SITE_LIMITS } from './siteLimits'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { structureTowers, TOWER_RADIUS } from './structureTowers'
import { exitReach } from './surroundingElements'
import { resolveTiers } from './tierLayout'

export type Site = NonNullable<StadiumSpec['site']>
export type SiteSide = 'north' | 'south' | 'east' | 'west'
export const SITE_SIDES: readonly SiteSide[] = ['north', 'south', 'east', 'west']

/** Room on each side of the lot when it is turned on (a choice of the project). */
export const SITE_START_MARGIN = 20

/** How far the stadium reaches from the center of the field, toward each side (meters). */
export type Extents = Record<SiteSide, number>

type SiteSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'> & Partial<Pick<StadiumSpec, 'facade' | 'exits' | 'towers'>>

/** The plan of the stadium: how far it reaches toward north (+X), south (-X), east (+Z) and west (-Z). */
export function stadiumExtents(spec: SiteSpec): Extents {
  const { field } = spec
  // The field and its run-off area are always part of it.
  const ext: Extents = { north: field.length / 2 + field.runoff, south: field.length / 2 + field.runoff, east: field.width / 2 + field.runoff, west: field.width / 2 + field.runoff }
  const reach = (x: number, z: number) => {
    ext.north = Math.max(ext.north, x)
    ext.south = Math.max(ext.south, -x)
    ext.east = Math.max(ext.east, z)
    ext.west = Math.max(ext.west, -z)
  }
  // The outside wall, out to the farthest pieces of the facade.
  const { facade, ...plain } = spec
  const flat = skinRuns(facadeSkin(plain, 0))
  const height = Math.max(0, ...flat.map((run) => run.top))
  const offset = STYLE_OFFSET + facadeDepth(facade) + profileDepth(facadeProfile(facade), height * 1.3)
  for (const run of skinRuns(facadeSkin(plain, offset))) for (const p of run.points) reach(p[0], p[2])

  // The roof: its eaves (roof points, phase 30) and the back-stays of the masts.
  const layout = resolvePlanLayout(spec)
  const eaves = Math.max(0, ...(roofWarp(spec)?.points.outer ?? []))
  const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
  for (const { placement, span } of spans) {
    const far = span.dBack + BACK_WALL_THICKNESS + Math.max(eaves, spec.roof.structure === 'masts' ? MAST_OFFSET + BACKSTAY_LENGTH : 0)
    const transform = sectionTransform(placement, field)
    for (const [x, z] of sectionPlan(placement, layout, field).path(far)) {
      const p = applyTransform(transform, [x, 0, z])
      reach(p[0], p[2])
    }
  }
  if (spec.roof.retractable) {
    const rails = buildRetractableRoof(spans, field, layout, roofLook(spec.roof), roofWarp(spec))
    if (rails) {
      reach(0, rails.reachZ)
      reach(0, -rails.reachZ)
    }
  }
  const crown = buildRoofCrown(spec)
  if (crown) {
    reach(crown.halfX, crown.halfZ)
    reach(-crown.halfX, -crown.halfZ)
  }
  if (spec.exits) for (const [x, z] of exitReach(spec)) reach(x, z)
  for (const tower of structureTowers(spec)) {
    reach(tower.x + TOWER_RADIUS, tower.z + TOWER_RADIUS)
    reach(tower.x - TOWER_RADIUS, tower.z - TOWER_RADIUS)
  }
  return ext
}

/** The lot as edges from the center of the field (north and east positive, south and west as distances). */
export function siteEdges(site: Site): Extents {
  return {
    north: site.offsetX + site.length / 2,
    south: site.length / 2 - site.offsetX,
    east: site.offsetZ + site.width / 2,
    west: site.width / 2 - site.offsetZ,
  }
}

/** Room left on each side between the stadium and the edge of the lot (negative: it does not fit). */
export function siteMargins(site: Site, extents: Extents): Extents {
  const edges = siteEdges(site)
  return { north: edges.north - extents.north, south: edges.south - extents.south, east: edges.east - extents.east, west: edges.west - extents.west }
}

/** How much the stadium passes the lot, summed over the sides (0 when it fits). */
export function siteOverflow(spec: SiteSpec & Pick<StadiumSpec, 'site'>): number {
  if (!spec.site) return 0
  const margins = siteMargins(spec.site, stadiumExtents(spec))
  return SITE_SIDES.reduce((sum, side) => sum + Math.max(0, -margins[side]), 0)
}

const round = (value: number, step: number) => Math.ceil(value / step - 1e-9) * step

/** The lot a stadium gets when the user turns it on: its plan plus SITE_START_MARGIN on each side. */
export function startingSite(extents: Extents): Site {
  const length = clampSize(round(extents.north + extents.south + 2 * SITE_START_MARGIN, 10))
  const width = clampSize(round(extents.east + extents.west + 2 * SITE_START_MARGIN, 10))
  return {
    length,
    width,
    offsetX: clampOffset(Math.round((extents.north - extents.south) / 2), length),
    offsetZ: clampOffset(Math.round((extents.east - extents.west) / 2), width),
  }
}

const clampSize = (size: number) => Math.min(2 * SITE_LIMITS.reach, Math.max(SITE_LIMITS.min, size))
/** The center of the lot moves only so far that it stays inside the reach. */
const clampOffset = (offset: number, size: number) => Math.max(-(SITE_LIMITS.reach - size / 2), Math.min(SITE_LIMITS.reach - size / 2, offset))

/**
 * Ranges of the four sliders. Sizes go down only to what still holds the stadium where it is; the
 * position moves only while the stadium still fits. A stadium that already passes the lot keeps the
 * current values as the limit (it can only get better).
 */
export function siteRanges(site: Site, extents: Extents): Record<keyof Site, { min: number; max: number; step: number }> {
  const step = SITE_LIMITS.step
  const sizeRange = (size: number, offset: number, far: number, near: number) => {
    const need = 2 * Math.max(far - offset, near + offset)
    const max = 2 * (SITE_LIMITS.reach - Math.abs(offset))
    return { min: Math.min(size, Math.max(SITE_LIMITS.min, round(need, step))), max: Math.max(size, max), step }
  }
  const offsetRange = (size: number, offset: number, far: number, near: number) => {
    // The lot edge on the far side must stay past `far`, and the near one past `near`.
    const low = Math.max(far - size / 2, -(SITE_LIMITS.reach - size / 2))
    const high = Math.min(size / 2 - near, SITE_LIMITS.reach - size / 2)
    return { min: Math.min(offset, Math.ceil(low)), max: Math.max(offset, Math.floor(high)), step: 1 }
  }
  return {
    length: sizeRange(site.length, site.offsetX, extents.north, extents.south),
    width: sizeRange(site.width, site.offsetZ, extents.east, extents.west),
    offsetX: offsetRange(site.length, site.offsetX, extents.north, extents.south),
    offsetZ: offsetRange(site.width, site.offsetZ, extents.east, extents.west),
  }
}

const SIDE_NAMES: Record<SiteSide, string> = { north: 'norte', south: 'sul', east: 'leste', west: 'oeste' }

/** The sides where the stadium passes the lot, in words: "12 m do lado norte e 3 m do lado leste". */
export function overflowText(margins: Extents): string {
  const parts = SITE_SIDES.filter((side) => margins[side] < -0.05).map((side) => `${Math.ceil(-margins[side])} m do lado ${SIDE_NAMES[side]}`)
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`
}

/** For the feasibility panel: the stadium passes its lot. */
export function checkSite(spec: StadiumSpec): FeasibilityResult[] {
  if (!spec.site) return []
  const margins = siteMargins(spec.site, stadiumExtents(spec))
  const excess = SITE_SIDES.reduce((sum, side) => sum + Math.max(0, -margins[side]), 0)
  if (excess <= 0.05) return []
  return [
    {
      id: 'site-overflow',
      level: 'block',
      message: `O estádio não cabe no lote: passa ${overflowText(margins)}.`,
      source: 'Lote do projeto',
      norm: false,
      excess,
    },
  ]
}
