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
}

/** The lot is inside its limits. */
export function siteInLimits(site: SiteSize): boolean {
  const inside = (size: number, offset: number) => size >= SITE_LIMITS.min && Math.abs(offset) + size / 2 <= SITE_LIMITS.reach + 1e-9
  return inside(site.length, site.offsetX) && inside(site.width, site.offsetZ)
}
