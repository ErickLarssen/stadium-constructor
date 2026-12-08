// The floor of the stadium (2026-12-07, owner's request): inside the stadium the ground is the
// stadium's own neutral floor, whatever the environment around it (core/surroundings.ts) or the
// plaza. Its edge is the first row of the lower tier, so it follows the real shape (rounded,
// square, rectangular, oval, straight ends); outside it, the environment's ground shows.
// Pure functions: no React, no three.js.

import { NO_ENVIRONMENT } from './surroundings'
import { isCornerAvailable, resolvePlanLayout, sectionsLayout, tierSectionPlan } from './sectionPlan'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierAt } from './tierLayout'

/** The color of the stadium floor: the neutral ground of before phase 20. */
export const STADIUM_FLOOR_COLOR = NO_ENVIRONMENT.groundColor

/**
 * The edge of the stadium floor (world [x, z] points, in order around the field), or null
 * without a lower tier. Every section the shape has counts (built or not): the floor is the
 * stadium's, even where a side is turned off. Where a corner is open, the edge goes straight
 * from one side to the next.
 */
export function stadiumFloorOutline(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>): [number, number][] | null {
  const lower = resolveTiers(spec.tiers).find((tier) => tier.level === 0)
  if (!lower) return null
  const plan = resolvePlanLayout(spec)
  const available = sectionsLayout(spec.layout)
  const points: [number, number][] = []
  for (const section of lower.sections) {
    if (!isCornerAvailable(section.placement, available)) continue
    const transform = sectionTransform(section.placement, spec.field)
    const own = tierAt(lower, section.placement)
    for (const [x, z] of tierSectionPlan(section.placement, own, plan, spec.field).path(own.setback)) {
      const [wx, , wz] = applyTransform(transform, [x, 0, z])
      points.push([wx, wz])
    }
  }
  // The front line goes once around the field center: in order of angle, without repeats
  // (neighbouring sections share their end points).
  points.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
  return points.filter((p, i) => {
    const prev = points[(i + points.length - 1) % points.length]
    return i === 0 ? Math.hypot(p[0] - points[points.length - 1][0], p[1] - points[points.length - 1][1]) > 1e-6 : Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-6
  })
}

/** Whether (x, z) is inside the outline (even-odd rule). */
export function insideOutline(outline: readonly [number, number][], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, zi] = outline[i]
    const [xj, zj] = outline[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
