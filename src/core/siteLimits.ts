// Sizes of the lot (phase 32). They are choices of the project, not norms: a lot of 120 m still holds a
// small stadium around the field, and the lot stays 100 m inside the far landscape (LANDSCAPE_INNER,
// 600 m), so the plaza and the streets still fit around it. No imports with code: the schema uses it.

export const SITE_LIMITS = { min: 120, reach: 500, step: 5 }

/**
 * Over a street (phase 32, step 2): only what is at least this high may pass the lot. The usual
 * vertical clearance over Brazilian roads, REFERENCIAS.md §4 (DNER/DNIT, Manual de Projeto Geométrico, 5.5.4).
 */
export const STREET_CLEARANCE = 5.5
/** The street drawn past a side of the lot: sidewalk, road, sidewalk (a look; the road as wide as ROAD_WIDTH of the surroundings). */
export const SIDEWALK_WIDTH = 3
export const STREET_ROAD_WIDTH = 14
/** How far past the lot the stadium may hang over a street: to the far side of it (the owner's choice, 2026-12-13). */
export const STREET_REACH = 2 * SIDEWALK_WIDTH + STREET_ROAD_WIDTH

/**
 * Sunken stadium (phase 32, step 3): the pitch stays at y = 0 and the street is this many meters up.
 * Up to 30 m, the SoFi case (REFERENCIAS.md §6: pitch 30 m below street level).
 */
export const SUNKEN_LIMITS = { min: 1, max: 30, step: 0.5 }
/**
 * Slope of the earth at the edge of the pit: 1 m across for every 1.5 m down, the usual cut in soil
 * (REFERENCIAS.md §4, [Secundária], DER-MG).
 */
export const SLOPE_RUN = 1 / 1.5
/**
 * Fill of the ground around a sunken stadium (owner's request, 2026-12-13). Real sunken stadiums leave
 * no open pit around them (REFERENCIAS.md §6): earth up to the outside wall (Berlin, Michigan), a hill
 * against it (Quzhou) or a lake (the BIG proposal for Washington). Without the field, "ground".
 */
export type SunkenFill = 'ground' | 'lake' | 'hill'
export const SUNKEN_FILLS: readonly SunkenFill[] = ['ground', 'lake', 'hill']
/**
 * Slope of a fill of earth (the hill): 3 m across for every 2 m up, the usual embankment
 * (REFERENCIAS.md §4, [Secundária], DER-MG).
 */
export const HILL_RUN = 3 / 2
/** The water of the lake this much below the street, at most half the depth (a look). */
export const LAKE_FREEBOARD = 1.5
/** A retaining wall at the edge of the pit, inside the lot (a look). */
export const RETAINING_WALL = 0.6
/** Room for a door where the street reaches the stand (a look): the street must be this much below its top. */
export const ENTRY_HEAD = 3

/** Height of the street above the pitch (0 when the stadium is not sunken). */
export function streetLevel(site: { sunken?: { depth: number } } | undefined): number {
  return site?.sunken?.depth ?? 0
}

/** The fill of a sunken stadium (old links without it: earth). */
export function sunkenFill(site: { sunken?: { depth: number; fill?: SunkenFill } } | undefined): SunkenFill {
  return site?.sunken?.fill ?? 'ground'
}

/** How far into the lot the edge of the pit reaches at its bottom: the slope, or the wall. Only the lake leaves the pit open. */
export function pitEdgeRun(site: { sunken?: { depth: number; edge: 'wall' | 'slope'; fill?: SunkenFill } } | undefined): number {
  if (!site?.sunken || sunkenFill(site) !== 'lake') return 0
  return site.sunken.edge === 'slope' ? site.sunken.depth * SLOPE_RUN : RETAINING_WALL
}

export type SiteSide = 'north' | 'south' | 'east' | 'west'
export const SITE_SIDES: readonly SiteSide[] = ['north', 'south', 'east', 'west']

/** The four numbers of a lot: length along the field (X), width across it (Z), and where its center is. */
export interface SiteSize {
  length: number
  width: number
  offsetX: number
  offsetZ: number
  /** Sides that face a street (the stadium may hang over them, high enough). */
  streets?: SiteSide[]
  /** Step 3: the pitch below the street, by `depth` meters; the ground around filled with earth, a lake (wall or slope at its edge) or a hill. */
  sunken?: { depth: number; edge: 'wall' | 'slope'; fill?: SunkenFill }
}

/** The lot is inside its limits. */
export function siteInLimits(site: SiteSize): boolean {
  const inside = (size: number, offset: number) => size >= SITE_LIMITS.min && Math.abs(offset) + size / 2 <= SITE_LIMITS.reach + 1e-9
  return inside(site.length, site.offsetX) && inside(site.width, site.offsetZ)
}
