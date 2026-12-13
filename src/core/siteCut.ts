// Where each section of the stadium leaves its lot (phase 32, step 2). Past that line, over a street,
// the stand stops standing on the ground: its rows hang (core/standGeometry.ts) and the facade starts
// at the clearance height (core/facadeSkin.ts). Pure functions, kept apart from core/site.ts so the
// geometry can use them without a cycle.

import { type PlanLayout, sectionPlan } from './sectionPlan'
import type { SiteSize } from './siteLimits'
import type { SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'

/** The lot as edges from the center of the field (north and east positive, south and west as distances). */
export function lotEdges(site: SiteSize): { north: number; south: number; east: number; west: number } {
  return {
    north: site.offsetX + site.length / 2,
    south: site.length / 2 - site.offsetX,
    east: site.offsetZ + site.width / 2,
    west: site.width / 2 - site.offsetZ,
  }
}

/** The stadium hangs over a street only where the lot has one. */
export function hasStreets(site: SiteSize | undefined): site is SiteSize {
  return (site?.streets?.length ?? 0) > 0
}

const FAR = 1000

/**
 * How far from the field line (local d) the outline of a section stays inside the lot. Infinity when
 * there is no street (nothing hangs then: a stadium that does not fit is blocked).
 */
export function groundLimit(placement: SectionPlacement, layout: PlanLayout, field: StadiumSpec['field'], site: SiteSize | undefined): number {
  if (!hasStreets(site)) return Infinity
  const edges = lotEdges(site)
  const plan = sectionPlan(placement, layout, field)
  const transform = sectionTransform(placement, field)
  const inside = (d: number) =>
    plan.path(d).every(([x, z]) => {
      const p = applyTransform(transform, [x, 0, z])
      return p[0] <= edges.north + 1e-6 && -p[0] <= edges.south + 1e-6 && p[2] <= edges.east + 1e-6 && -p[2] <= edges.west + 1e-6
    })
  if (inside(FAR)) return Infinity
  if (!inside(0)) return 0
  let [low, high] = [0, FAR]
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2
    if (inside(middle)) low = middle
    else high = middle
  }
  return low
}
