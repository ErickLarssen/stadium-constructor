// The four outer corners of the stadium where something stands on the ground outside the stands: the
// helical ramps (core/exitRamps.ts) and the structural towers (core/structureTowers.ts). Pure
// functions: no React, no three.js. (Until 2026-12-12 this file also built outside stair towers; the
// owner took them out.)
//
//   seen from above (one corner)
//        stand  ╲
//                ●──▶ outward (the diagonal of the stadium)
//        stand  ╱

import { facadeReach } from './catalog/facadeDepth'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { placementBoxWall } from './boxWall'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierBackEdge, tierTopHeight, tierAt } from './tierLayout'

/** Gap between the stand and what stands outside it. */
export const TOWER_GAP = 1.5
/** A ramp is only built where the stand is at least this tall. */
export const MIN_TOWER_HEIGHT = 3

/** Where a tower goes: the outer point of the stand at one corner (world), the outward direction, the height to climb. */
export interface ExitAnchor {
  x: number
  z: number
  /** Unit vector, outward (away from the stadium). */
  ux: number
  uz: number
  height: number
  /** How far the facade stands out from the stand there (catalogue facades, phase 29): what goes outside starts past it. */
  reach: number
}

/**
 * The four corners where the towers go. In each quarter of the stadium the outline of every
 * built section is taken at the back of its tier: with a corner section there, the tower goes
 * outside its farthest point along the diagonal; without one (rectangular stadium, open
 * corner), it goes in the empty corner between the two sides.
 */
export function exitAnchors(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'> & Partial<Pick<StadiumSpec, 'facade'>>, minHeight = MIN_TOWER_HEIGHT): ExitAnchor[] {
  const layout = resolvePlanLayout(spec)
  const { field } = spec
  const anchors: ExitAnchor[] = []
  const tiers = resolveTiers(spec.tiers)
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    const size = Math.hypot(field.length, field.width)
    const diag = [(sx * field.length) / size, (sz * field.width) / size]
    let best: { x: number; z: number; dot: number; height: number } | undefined
    let maxX = 0
    let maxZ = 0
    let boxHeight = 0
    let corner = false
    for (const resolvedTier of tiers) {
      for (const section of resolvedTier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const tier = tierAt(resolvedTier, section.placement)
        // A "paredão de camarotes" (phase 26): the side ends behind it and goes up to its top.
        const wall = section.boxWall ? placementBoxWall(tiers, section.placement, layout) : undefined
        const height = Math.max(tierTopHeight(tier), wall?.top ?? 0)
        const transform = sectionTransform(section.placement, field)
        const points = sectionPlan(section.placement, layout, field)
          .path(Math.max(tierBackEdge(tier), wall?.to ?? 0))
          .map(([px, pz]) => applyTransform(transform, [px, 0, pz]))
          .filter(([x, , z]) => x * sx > 1e-6 && z * sz > 1e-6)
        if (points.length === 0) continue
        const isCorner = section.placement.kind === 'corner'
        corner ||= isCorner
        for (const [x, , z] of points) {
          maxX = Math.max(maxX, x * sx)
          maxZ = Math.max(maxZ, z * sz)
          boxHeight = Math.max(boxHeight, height)
          if (!isCorner) continue
          const dot = x * diag[0] + z * diag[1]
          if (!best || dot > best.dot + 1e-6 || (Math.abs(dot - best.dot) <= 1e-6 && height > best.height)) best = { x, z, dot, height }
        }
      }
    }
    if (corner && best) {
      if (best.height >= minHeight) anchors.push({ x: best.x, z: best.z, ux: diag[0], uz: diag[1], height: best.height, reach: facadeReach(spec.facade, best.height) })
    } else if (maxX > 0 && maxZ > 0 && boxHeight >= minHeight) {
      // No corner stand: the empty corner between the two sides.
      anchors.push({ x: sx * maxX, z: sz * maxZ, ux: diag[0], uz: diag[1], height: boxHeight, reach: facadeReach(spec.facade, boxHeight) })
    }
  }
  return anchors
}
