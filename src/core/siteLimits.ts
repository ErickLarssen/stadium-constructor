// Sizes of the lot (phase 32). They are choices of the project, not norms: a lot of 120 m still holds a
// small stadium around the field, and the lot stays 100 m inside the far landscape (LANDSCAPE_INNER,
// 600 m), so the plaza and the streets still fit around it. No imports with code: the schema uses it.

export const SITE_LIMITS = { min: 120, reach: 500, step: 5 }

/** The four numbers of a lot: length along the field (X), width across it (Z), and where its center is. */
export interface SiteSize {
  length: number
  width: number
  offsetX: number
  offsetZ: number
}

/** The lot is inside its limits. */
export function siteInLimits(site: SiteSize): boolean {
  const inside = (size: number, offset: number) => size >= SITE_LIMITS.min && Math.abs(offset) + size / 2 <= SITE_LIMITS.reach + 1e-9
  return inside(site.length, site.offsetX) && inside(site.width, site.offsetZ)
}
