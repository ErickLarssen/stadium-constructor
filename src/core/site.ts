// The lot (phase 32): a rectangle of ground, lined up with the field, that the stadium must fit in.
// Everything that stands on the ground or hangs over it counts: stands and facade, roof eaves, mast
// stays, outside ramps, structural towers, arches and the rails of a retractable roof.
// Step 2: over a side that faces a street, what is at least STREET_CLEARANCE high may pass the lot, up
// to the far side of the street (STREET_REACH); what is lower must still be inside. Pure functions.

import { facadeDepth, facadeProfile, STYLE_OFFSET } from './catalog/facadeDepth'
import { buildRoofCrown } from './catalog/roofCrown'
import { roofLook } from './catalog/roofs'
import { skinRuns } from './catalog/skinRun'
import { profileDepth } from './catalog/wallProfile'
import { facadeSkin } from './facadeSkin'
import type { FeasibilityResult } from './feasibility'
import { buildRetractableRoof } from './retractableRoof'
import { ALL_PLACEMENTS, BACK_WALL_THICKNESS, stadiumRoofSpans } from './roofGeometry'
import { roofWarp } from './roofShape'
import { placementBoxWall } from './boxWall'
import { BACKSTAY_LENGTH, MAST_OFFSET } from './roofStructure'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { hasStreets, lotEdges } from './siteCut'
import { ENTRY_HEAD, pitEdgeRun, SITE_LIMITS, SITE_SIDES, type SiteSide, STREET_CLEARANCE, STREET_REACH, streetLevel, sunkenFill, SUNKEN_LIMITS } from './siteLimits'
import type { SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, buildStandColumns, sectionTransform } from './standGeometry'
import { structureTowers, TOWER_RADIUS } from './structureTowers'
import { exitReach } from './surroundingElements'
import { OVERHANG_THICKNESS, resolveTiers, tierAt, tierTopHeight } from './tierLayout'

export type Site = NonNullable<StadiumSpec['site']>
export { SITE_SIDES, type SiteSide }

/** Room on each side of the lot when it is turned on (a choice of the project). */
export const SITE_START_MARGIN = 20

/** How far the stadium reaches from the center of the field, toward each side (meters). */
export type Extents = Record<SiteSide, number>

type SiteSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'> & Partial<Pick<StadiumSpec, 'facade' | 'exits' | 'towers' | 'site'>>

/** The field and its run-off area (always part of the stadium), and a function that widens it to a point. */
function startExtents(field: StadiumSpec['field']): [Extents, (x: number, z: number) => void] {
  const ext: Extents = { north: field.length / 2 + field.runoff, south: field.length / 2 + field.runoff, east: field.width / 2 + field.runoff, west: field.width / 2 + field.runoff }
  const reach = (x: number, z: number) => {
    ext.north = Math.max(ext.north, x)
    ext.south = Math.max(ext.south, -x)
    ext.east = Math.max(ext.east, z)
    ext.west = Math.max(ext.west, -z)
  }
  return [ext, reach]
}

/** Widens the extents to the outline of a section at distance d from the field line. */
function reachSection(spec: Pick<StadiumSpec, 'field'>, layout: ReturnType<typeof resolvePlanLayout>, placement: SectionPlacement, d: number, reach: (x: number, z: number) => void) {
  const transform = sectionTransform(placement, spec.field)
  for (const [x, z] of sectionPlan(placement, layout, spec.field).path(d)) {
    const p = applyTransform(transform, [x, 0, z])
    reach(p[0], p[2])
  }
}

/** What stands on the ground whatever the lot: outside ramps, structural towers. */
function reachGroundPieces(spec: SiteSpec, reach: (x: number, z: number) => void) {
  if (spec.exits) for (const [x, z] of exitReach(spec)) reach(x, z)
  for (const tower of structureTowers(spec)) {
    reach(tower.x + TOWER_RADIUS, tower.z + TOWER_RADIUS)
    reach(tower.x - TOWER_RADIUS, tower.z - TOWER_RADIUS)
  }
}

/** The plan of the stadium: how far it reaches toward north (+X), south (-X), east (+Z) and west (-Z). */
export function stadiumExtents(spec: SiteSpec): Extents {
  const { field } = spec
  const [ext, reach] = startExtents(field)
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
    reachSection(spec, layout, placement, span.dBack + BACK_WALL_THICKNESS + Math.max(eaves, spec.roof.structure === 'masts' ? MAST_OFFSET + BACKSTAY_LENGTH : 0), reach)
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
  reachGroundPieces(spec, reach)
  return ext
}

/**
 * What of the stadium is lower than STREET_CLEARANCE (it can not hang over a street): the rows whose
 * underside would be lower than that, a wall of boxes, the stays of the masts, ramps and towers.
 */
export function groundExtents(spec: SiteSpec): Extents {
  const [ext, reach] = startExtents(spec.field)
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  // A sunken stadium (step 3): the clearance counts from the street.
  const clearance = streetLevel(spec.site) + STREET_CLEARANCE
  for (const tier of tiers) {
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      const own = tierAt(tier, section.placement)
      const low = buildStandColumns(own).filter((column) => column.top - OVERHANG_THICKNESS < clearance)
      if (low.length > 0) reachSection(spec, layout, section.placement, Math.max(...low.map((column) => column.dEnd)), reach)
    }
  }
  // A wall of boxes (phase 26) stands on the ground.
  for (const placement of ALL_PLACEMENTS) {
    const wall = placementBoxWall(tiers, placement, layout)
    if (wall) reachSection(spec, layout, placement, wall.to, reach)
  }
  if (spec.roof.structure === 'masts') {
    for (const { placement, span } of stadiumRoofSpans(tiers, spec.roof, layout)) reachSection(spec, layout, placement, span.dBack + BACK_WALL_THICKNESS + MAST_OFFSET + BACKSTAY_LENGTH, reach)
  }
  reachGroundPieces(spec, reach)
  return ext
}

/**
 * What the edges of the lot must hold, side by side. Without a street it is the whole stadium. On a
 * side with a street, the ground part must be inside and the rest may pass by up to STREET_REACH.
 */
export function siteNeeds(spec: SiteSpec): Extents {
  const all = stadiumExtents(spec)
  const run = pitEdgeRun(spec.site)
  if (!hasStreets(spec.site) && run === 0) return all
  const streets = new Set(spec.site?.streets ?? [])
  const ground = groundExtents(spec)
  const need = { ...all }
  // Sunken (step 3): what stands on the bottom of the pit must clear its wall or slope.
  for (const side of SITE_SIDES) need[side] = Math.max(ground[side] + run, streets.has(side) ? all[side] - STREET_REACH : all[side])
  return need
}

/** The top of the highest stand (meters above the pitch). */
export function standsTop(spec: Pick<StadiumSpec, 'tiers'>): number {
  return Math.max(0, ...resolveTiers(spec.tiers).map((tier) => tierTopHeight(tier)))
}

/** Deepest the pitch can go: the street must meet the stands, ENTRY_HEAD below their top, and at most SUNKEN_LIMITS.max. */
export function maxSunkenDepth(spec: Pick<StadiumSpec, 'tiers'>): number {
  return Math.max(SUNKEN_LIMITS.min, Math.min(SUNKEN_LIMITS.max, Math.floor((standsTop(spec) - ENTRY_HEAD) / SUNKEN_LIMITS.step) * SUNKEN_LIMITS.step))
}

/** Where the street reaches the stands: the tier (1 = lowest) and its row at street level. */
export function streetEntry(spec: Pick<StadiumSpec, 'tiers' | 'site'>): { tier: number; row: number } | null {
  const level = streetLevel(spec.site)
  if (level <= 0) return null
  const tiers = resolveTiers(spec.tiers)
  for (let i = 0; i < tiers.length; i++) {
    const columns = buildStandColumns(tiers[i])
    const k = columns.findIndex((column) => column.top >= level)
    if (k >= 0) return { tier: i + 1, row: Math.min(tiers[i].rows, k + 1) }
  }
  return null
}

/** How much the street of a sunken stadium is above where it can be (0 when it is fine). */
function sunkenExcess(spec: SiteSpec): number {
  const level = streetLevel(spec.site)
  return level > 0 ? Math.max(0, level - maxSunkenDepth(spec)) : 0
}

/** How far the stadium hangs past the lot over each street (0 where it does not). */
export function streetOverhangs(spec: SiteSpec): Extents {
  const none: Extents = { north: 0, south: 0, east: 0, west: 0 }
  if (!hasStreets(spec.site)) return none
  const edges = lotEdges(spec.site)
  const all = stadiumExtents(spec)
  for (const side of spec.site.streets ?? []) none[side] = Math.max(0, Math.min(all[side] - edges[side], STREET_REACH))
  return none
}

/** The lot as edges from the center of the field (north and east positive, south and west as distances). */
export function siteEdges(site: Site): Extents {
  return lotEdges(site)
}

/** Room left on each side between the stadium and the edge of the lot (negative: it does not fit). */
export function siteMargins(site: Site, extents: Extents): Extents {
  const edges = siteEdges(site)
  return { north: edges.north - extents.north, south: edges.south - extents.south, east: edges.east - extents.east, west: edges.west - extents.west }
}

/** How much the stadium passes the lot, summed over the sides (0 when it fits). */
export function siteOverflow(spec: SiteSpec & Pick<StadiumSpec, 'site'>): number {
  if (!spec.site) return 0
  const margins = siteMargins(spec.site, siteNeeds(spec))
  return SITE_SIDES.reduce((sum, side) => sum + Math.max(0, -margins[side]), 0) + sunkenExcess(spec)
}

/** Why the stadium does not fit its lot, in words (for the notices). Empty when it fits. */
export function siteBlockText(spec: SiteSpec): string {
  if (!spec.site) return ''
  const parts: string[] = []
  const sides = overflowText(siteMargins(spec.site, siteNeeds(spec)))
  if (sides) parts.push(`passaria ${sides}${spec.site.sunken ? ' (no fundo, conta o ' + (spec.site.sunken.edge === 'slope' ? 'talude' : 'muro') + ')' : ''}`)
  if (sunkenExcess(spec) > 0) parts.push(`a rua ficaria a menos de ${ENTRY_HEAD} m do topo da arquibancada (no máximo ${maxSunkenDepth(spec).toLocaleString('pt-BR')} m de rebaixo)`)
  return parts.join('; ')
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
export function siteRanges(site: Site, extents: Extents): Record<'length' | 'width' | 'offsetX' | 'offsetZ', { min: number; max: number; step: number }> {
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

/** For the feasibility panel: the stadium passes its lot (block), or hangs over a street (warning). */
export function checkSite(spec: StadiumSpec): FeasibilityResult[] {
  if (!spec.site) return []
  const results: FeasibilityResult[] = []
  const excess = siteOverflow(spec)
  if (excess > 0.05) {
    results.push({
      id: 'site-overflow',
      level: 'block',
      message: `O estádio não cabe no lote: ${siteBlockText(spec)}.${hasStreets(spec.site) ? STREET_RULE : ''}`,
      source: 'Lote do projeto',
      norm: false,
      excess,
    })
  }
  const hang = streetOverhangs(spec)
  const sides = SITE_SIDES.filter((side) => hang[side] > 0.05)
  if (sides.length > 0) {
    const parts = sides.map((side) => `${Math.ceil(hang[side])} m do lado ${SIDE_NAMES[side]}`)
    const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`
    results.push({
      id: 'site-street-overhang',
      level: 'warning',
      message: `A arquibancada avança sobre a rua: ${text}, sem apoio no chão e a mais de ${STREET_CLEARANCE.toLocaleString('pt-BR')} m da rua.`,
      source: 'DNER/DNIT, gabarito vertical',
      norm: false,
      excess: sides.reduce((sum, side) => sum + hang[side], 0),
    })
  }
  const entry = streetEntry(spec)
  if (spec.site.sunken) {
    results.push({
      id: 'site-sunken',
      level: 'info',
      message: `Gramado ${spec.site.sunken.depth.toLocaleString('pt-BR')} m abaixo da rua, ${FILL_TEXT[sunkenFill(spec.site)]}${entry ? `: o público entra pela fileira ${entry.row} do ${entry.tier}º anel` : ''}.`,
      source: 'Casos reais: SoFi, Olympiastadion de Berlim, Quzhou (REFERENCIAS §6)',
      norm: false,
      excess: 0,
    })
  }
  return results
}

const FILL_TEXT = { ground: 'com aterro em volta', lake: 'com um lago em volta', hill: 'com uma colina em volta' } as const

/** Why a stadium over a street still does not fit (appended to the messages). */
export const STREET_RULE = ` Sobre a rua só pode avançar o que fica a mais de ${STREET_CLEARANCE.toLocaleString('pt-BR')} m da rua, até o outro lado dela.`
