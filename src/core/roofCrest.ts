// The club crest painted on top of the roof over the main side (phase 19, step 4), seen from the
// sky. Pure functions: no React, no three.js.
//
// The crest lies on the roof of the west side, in the middle of its length and of its depth,
// tilted like the roof (the roof rises toward the field). It reads upright from above, for
// someone over the west side looking at the field: the top of the crest points to the field (+z).

import { roofLook } from './catalog/roofs'
import { RIB_HEIGHT, roofTopAt, stadiumRoofSpans } from './roofGeometry'
import { middleAngle, roofWarp } from './roofShape'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers } from './tierLayout'

/** At most this share of the roof depth, and at most this many meters. */
export const ROOF_CREST_SHARE = 0.8
export const ROOF_CREST_MAX = 40
/** Smaller than this is not worth painting (meters). */
export const ROOF_CREST_MIN = 4
/** Paint this far above the roof surface (no flicker). */
export const ROOF_CREST_LIFT = 0.05

const WEST: SectionPlacement = { kind: 'side', side: 'west' }

export interface RoofCrest {
  /** Center of the square (world, meters). */
  center: [number, number, number]
  size: number
  /** How much the square rises toward the field (+z), in radians. */
  tilt: number
}

type RoofCrestSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>

/** The point of the west plan line `d` meters out from the field, in the middle of the side (local x = 0). */
function middleAt(plan: ReturnType<typeof sectionPlan>, d: number): [number, number] {
  const path = plan.path(d)
  for (let i = 1; i < path.length; i++) {
    const [x0, z0] = path[i - 1]
    const [x1, z1] = path[i]
    if ((x0 <= 0 && x1 >= 0) || (x0 >= 0 && x1 <= 0)) {
      const t = x1 === x0 ? 0 : (0 - x0) / (x1 - x0)
      return [0, z0 + (z1 - z0) * t]
    }
  }
  return [0, d]
}

/** The crest on the west roof, or null (no roof there, or too narrow). */
export function roofCrest(spec: RoofCrestSpec): RoofCrest | null {
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const plain = stadiumRoofSpans(tiers, spec.roof, layout).find((s) => s.placement.kind === 'side' && s.placement.side === 'west')?.span
  if (!plain) return null
  // With roof points (phase 30): the roof as it is in the middle of the side.
  const over = roofWarp(spec)?.over(plain)
  const span = over?.spanAt(middleAngle(WEST, layout, spec.field, plain.dFront)) ?? plain
  const style = roofLook(spec.roof)
  const extra = style === 'membrane' ? RIB_HEIGHT : 0
  const top = (d: number) => roofTopAt(span, style, d) + extra
  const plan = sectionPlan(WEST, layout, spec.field)
  const transform = sectionTransform(WEST, spec.field)

  const depth = span.dBack - span.dFront
  const size = Math.min(ROOF_CREST_MAX, depth * ROOF_CREST_SHARE)
  if (size < ROOF_CREST_MIN) return null
  const middle = (span.dFront + span.dBack) / 2
  const dNear = middle - size / 2
  const dFar = middle + size / 2
  // Tilted like the chord of the roof under it, lifted over its highest bulge (the arch).
  const yNear = top(dNear)
  const yFar = top(dFar)
  const [, zNear] = middleAt(plan, dNear)
  const [, zFar] = middleAt(plan, dFar)
  const run = Math.abs(zFar - zNear)
  let lift = 0
  for (let k = 0; k <= 16; k++) {
    const t = k / 16
    lift = Math.max(lift, top(dNear + (dFar - dNear) * t) - (yNear + (yFar - yNear) * t))
  }
  const [, zMid] = middleAt(plan, middle)
  // Where the points make the roof rise beside the middle, the flat crest goes over it.
  if (over) {
    for (const side of [-1, -0.5, 0.5, 1]) {
      for (const t of [0, 0.5, 1]) {
        const [x, , z] = applyTransform(transform, [(side * size) / 2, 0, zNear + (zFar - zNear) * t])
        const { d, up } = over.source(x, z)
        lift = Math.max(lift, roofTopAt(plain, style, d) + extra + up - (yNear + (yFar - yNear) * t))
      }
    }
  }
  const y = (yNear + yFar) / 2 + lift + ROOF_CREST_LIFT
  const center = applyTransform(transform, [0, y, zMid])
  // Projected on the ground the square is a bit shorter than `size`: keep its side as the slope length.
  const tilt = Math.atan2(yNear - yFar, run)
  return { center: [center[0], center[1], center[2]], size: Math.min(size, run / Math.cos(tilt)), tilt }
}
