// "Câmera sentada" (phase 24, step 4): see the game from one seat.
// Pure functions: no React, no three.js.
//
// The eye is SEATED_EYE_HEIGHT above the step of the seat (the same reference as the C value and
// the rain angle), and the camera starts looking at the center of the field. To look around, the
// scene turns the camera around a point just in front of the eye (SEAT_PIVOT_DISTANCE).

import { rainAngle, rowRainAngles, rainClass, type RainClass, rainCover, sectionRainSpan } from './rainCover'
import type { SeatModel, SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, type PlacementTransform } from './standGeometry'
import { resolveTiers, SEATED_EYE_HEIGHT, tierAt } from './tierLayout'
import { farCornerDistance, rowCValues, viewClass, type ViewClass } from './viewQuality'

type Vec3 = [number, number, number]

/** How far in front of the eye the camera turns around: small, so turning feels like turning the head. */
export const SEAT_PIVOT_DISTANCE = 0.1

/** The seat the user is sitting on. `position` is the seat in the world (on its step). */
export interface ChosenSeat {
  sectionId: string
  tierId: string
  /** Seat model group and index inside it (to find the seat again after an edit). */
  model: SeatModel
  index: number
  placement: SectionPlacement
  /** Row of the seat (0 = front row). */
  row: number
  position: Vec3
}

/** The seat in the world, from its position in the section's local frame. */
export function seatWorldPosition(local: Vec3, transform: PlacementTransform): Vec3 {
  return applyTransform(transform, local)
}

/** The eyes of whoever sits on a seat (world). */
export function seatEye(position: Vec3): Vec3 {
  return [position[0], position[1] + SEATED_EYE_HEIGHT, position[2]]
}

/**
 * The point the camera turns around: SEAT_PIVOT_DISTANCE in front of the eye, toward the center of
 * the field at grass level.
 */
export function seatPivot(eye: Vec3, look: Vec3 = [0, 0, 0]): Vec3 {
  const dx = look[0] - eye[0]
  const dy = look[1] - eye[1]
  const dz = look[2] - eye[2]
  const length = Math.hypot(dx, dy, dz)
  if (length < 1e-9) return [eye[0], eye[1], eye[2] + SEAT_PIVOT_DISTANCE]
  const k = SEAT_PIVOT_DISTANCE / length
  return [eye[0] + dx * k, eye[1] + dy * k, eye[2] + dz * k]
}

/** What the seat box shows: the view and the rain at that seat (same numbers as the two maps). */
export interface SeatReport {
  /** Level of the tier (for its name) and how many tiers there are. */
  tierLevel: number
  tierCount: number
  /** C value of the row in mm; Infinity in the first row (nobody in front). */
  cValue: number
  /** Distance to the farthest corner of the field, in meters. */
  distance: number
  view: ViewClass
  /** Angle to the roof edge (degrees from the vertical). */
  rainAngle: number
  rain: RainClass
  /** A closed retractable roof covers everybody. */
  allCovered: boolean
}

/** The report of a seat, or null when its tier no longer exists. */
export function seatReport(spec: Pick<StadiumSpec, 'tiers' | 'roof' | 'layout' | 'field'>, seat: ChosenSeat): SeatReport | null {
  const tiers = resolveTiers(spec.tiers)
  const found = tiers.find((t) => t.id === seat.tierId)
  const tier = found && tierAt(found, seat.placement)
  if (!tier || seat.row >= tier.rows) return null
  const cValue = rowCValues(tier)[seat.row]
  const distance = farCornerDistance(seat.position, spec.field)
  const cover = rainCover(spec)
  const eye = seatEye(seat.position)
  const span = sectionRainSpan(cover, seat.placement)
  // A corner ramp (phase 26): the row's value (the worse end), like the rain map.
  const angle = tier.transition
    ? rowRainAngles(tier, span)[seat.row]
    : rainAngle(tier.setback + (seat.row + 0.5) * tier.rowDepth, eye[1], span)
  return {
    tierLevel: tier.level,
    tierCount: tiers.length,
    cValue,
    distance,
    view: viewClass(cValue, distance),
    rainAngle: angle,
    rain: cover.allCovered ? 2 : rainClass(angle),
    allCovered: cover.allCovered,
  }
}
