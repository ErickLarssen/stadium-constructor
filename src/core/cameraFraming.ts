// Where to put the camera so the whole stadium fits on screen.
// Pure functions: no React, no three.js.
//
// 1. stadiumBounds(): how far the stadium reaches from the center (stands, roof, field).
// 2. framingView(): from that size, how far away the camera must be. The camera always
//    looks at the center of the field from the same direction (front-right, from above).

import { BACK_WALL_THICKNESS, roofTopHeight, stadiumRoofSpans } from './roofGeometry'
import { placementBoxWall, SIDE_PLACEMENTS } from './boxWall'
import { BACKSTAY_LENGTH, MAST_OFFSET, mastTopHeight } from './roofStructure'
import { buildRetractableRoof } from './retractableRoof'
import { ENVELOPE_THICKNESS, envelopeReach, stadiumEnvelope } from './envelope'
import type { StadiumSpec } from './spec'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { resolveTiers, tierBackEdge, tierTopHeight, tierVersions } from './tierLayout'

type Vec3 = [number, number, number]

/** Direction from the center of the field to the camera (front-right, about 26° above the ground). */
const VIEW_DIRECTION: Vec3 = [90, 70, 110]
/**
 * How tight the framing is. 1 would fit a ball around the whole stadium; less is closer,
 * because a stadium is low and flat (seen from above it fills the screen sooner).
 * Chosen by eye: the default stadium opens at ~175 m and the biggest ones keep a margin.
 */
const FIT_FACTOR = 0.82
/** The same for an envelope: its exact reach is known (no empty corners of a box), so it needs more margin. */
const ENVELOPE_FIT_FACTOR = 0.95
/** The automatic framing never puts the camera closer than this. */
export const MIN_CAMERA_DISTANCE = 20
/**
 * How close the user can zoom (orbit controls). Small, so a goal, a box or any part of the
 * stands can be seen up close (the wheel zooms toward the point under the cursor).
 */
export const MIN_ZOOM_DISTANCE = 5
/** Default farthest zoom; it grows for stadiums too big to fit. */
export const BASE_MAX_DISTANCE = 400

export interface StadiumBounds {
  /** Distance from the center to the outer edge along the field length (X) and width (Z). */
  halfLength: number
  halfWidth: number
  /** Highest point (top step or roof). */
  height: number
  /** Farthest point from the center, seen from above, when it is known to be nearer than the corner of the box (an envelope). */
  radius?: number
}

/** How far the stadium reaches. Only tiers with at least one side/corner turned on count. */
export function stadiumBounds(spec: StadiumSpec): StadiumBounds {
  const { field } = spec
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers).filter((tier) => tier.sections.some((section) => isSectionBuilt(section, layout)))

  let depth = field.runoff // with no stands, the runoff area is the edge
  let height = 0
  for (const tier of tiers.flatMap(tierVersions)) {
    depth = Math.max(depth, tierBackEdge(tier))
    height = Math.max(height, tierTopHeight(tier))
  }
  // "Paredões de camarotes" (phase 26).
  for (const placement of SIDE_PLACEMENTS) {
    const wall = placementBoxWall(tiers, placement, layout)
    if (!wall) continue
    depth = Math.max(depth, wall.to)
    height = Math.max(height, wall.top)
  }
  for (const { span } of stadiumRoofSpans(tiers, spec.roof, layout)) {
    depth = Math.max(depth, span.dBack + BACK_WALL_THICKNESS)
    height = Math.max(height, roofTopHeight(span, spec.roof.style))
    if (spec.roof.structure === 'masts') {
      // Masts stand behind the stands and rise above the roof; their back-stays reach farther out.
      depth = Math.max(depth, span.dBack + BACK_WALL_THICKNESS + MAST_OFFSET + BACKSTAY_LENGTH)
      height = Math.max(height, mastTopHeight(span, spec.roof.style))
    }
  }
  if (spec.roof.retractable) {
    // The rails run over the side roofs, above everything; the open panels can stick out past them.
    const retractable = buildRetractableRoof(stadiumRoofSpans(tiers, spec.roof, layout), field, layout, spec.roof.style)
    if (retractable) {
      height = Math.max(height, retractable.top)
      depth = Math.max(depth, retractable.reachZ - field.width / 2 - layout.oval.z)
    }
  }
  // An oval reaches farther: its ellipses are pushed out by the oval offsets.
  const { oval } = layout
  const halfLength = field.length / 2 + depth + oval.x
  const halfWidth = field.width / 2 + depth + oval.z
  // The envelope (phase 29) is outside everything.
  const envelope = stadiumEnvelope(spec)
  if (!envelope) return { halfLength, halfWidth, height }
  return { halfLength: Math.max(halfLength, envelope.a + ENVELOPE_THICKNESS), halfWidth: Math.max(halfWidth, envelope.b + ENVELOPE_THICKNESS), height: Math.max(height, envelope.top), radius: envelopeReach(envelope) }
}

export interface FramingView {
  /** Camera position; it looks at the center of the field (0, 0, 0). */
  position: Vec3
  distance: number
  /** Farthest zoom allowed for this stadium. */
  maxDistance: number
}

/**
 * @param fovDegrees vertical field of view of the camera
 * @param aspect     screen width / height (a narrow screen needs the camera farther away)
 */
export function framingView(bounds: StadiumBounds, fovDegrees: number, aspect: number): FramingView {
  // Radius of a ball around the whole stadium.
  const radius = Math.hypot(bounds.radius ?? Math.hypot(bounds.halfLength, bounds.halfWidth), bounds.height / 2)
  // The narrowest side of the screen limits what fits.
  const halfVertical = (fovDegrees * Math.PI) / 360
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * aspect)
  const halfAngle = Math.min(halfVertical, halfHorizontal)

  const distance = Math.max(MIN_CAMERA_DISTANCE, (radius / Math.tan(halfAngle)) * (bounds.radius === undefined ? FIT_FACTOR : ENVELOPE_FIT_FACTOR))
  const length = Math.hypot(...VIEW_DIRECTION)
  const position = VIEW_DIRECTION.map((v) => (v / length) * distance) as Vec3
  return { position, distance, maxDistance: Math.max(BASE_MAX_DISTANCE, distance * 1.5) }
}

/** Each "+" or "−" click moves the camera this many times closer or farther (about 20%). */
export const ZOOM_STEP = 1.25

/** Camera distance after one zoom click, kept between the zoom limits. */
export function zoomDistance(current: number, direction: 'in' | 'out', min: number, max: number): number {
  const next = direction === 'in' ? current / ZOOM_STEP : current * ZOOM_STEP
  return Math.min(max, Math.max(min, next))
}
