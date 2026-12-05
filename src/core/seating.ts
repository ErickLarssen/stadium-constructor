// Sector types (phase 11): how the seats of a section are laid out.
// Pure functions: no React, no three.js.
//
// Every section has a type (section.seating):
//   popular = standard seats, 0.50 m each (the default)
//   vip     = wider seats, 0.60 m each
// A straight side can also have a "tribuna de honra" (section.tribune): a block of even
// wider seats (0.75 m) in the middle of the side, with an aisle on each side of it.
//
// The legroom stays the tier's "rowDepth": the concrete steps of a tier are one piece,
// so every section of a tier has the same step depth.
//
// zoneLegs() turns the seat legs of a row (from sectionPlan) into pieces, each with its
// zone and seat width. Capacity and seat drawing both use it, so they always agree.

import { AISLE_WIDTH, SEAT_WIDTH } from './constants'
import { legLength, type SeatLeg } from './sectionPlan'
import type { SeatModel, Section } from './spec'

/** Where a seat is: a popular sector, a VIP sector or the tribuna de honra. */
export type SeatZone = 'popular' | 'vip' | 'tribune'

/** Width taken by one seat along a row, per zone. */
export const ZONE_SEAT_WIDTH: Record<SeatZone, number> = {
  popular: SEAT_WIDTH,
  vip: 0.6,
  tribune: 0.75,
}

/** Width of the tribuna de honra block, in meters (slider range). */
export const TRIBUNE_WIDTH = { min: 10, max: 40, step: 1, default: 20 } as const

/** The seating choices of a section (all optional: popular, its default seat, no tribune). */
export type SectionSeating = Pick<Section, 'seating' | 'tribune' | 'seatModel'>

/** The seat model each zone gets when the section does not choose one. */
export const ZONE_SEAT_MODEL: Record<SeatZone, SeatModel> = {
  popular: 'simple',
  vip: 'highBack',
  tribune: 'armchair',
}

/** The seat model of a zone in a section: the tribune always has armchairs; elsewhere the section's choice wins. */
export function zoneSeatModel(zone: SeatZone, seating: SectionSeating): SeatModel {
  if (zone === 'tribune') return ZONE_SEAT_MODEL.tribune
  return seating.seatModel ?? ZONE_SEAT_MODEL[zone]
}

/** A piece of a row: where its seats go, their zone and their width. */
export interface ZoneLeg {
  leg: SeatLeg
  zone: SeatZone
  seatWidth: number
}

/** The zone of a section's seats outside the tribune. */
export function sectionZone(seating: SectionSeating): SeatZone {
  return seating.seating === 'vip' ? 'vip' : 'popular'
}

/** The piece of a leg between distances `from` and `to` (meters along the leg, from its start). */
export function subLeg(leg: SeatLeg, from: number, to: number): SeatLeg {
  const length = legLength(leg)
  if (leg.kind === 'line') {
    const at = (s: number): [number, number] => [
      leg.start[0] + ((leg.end[0] - leg.start[0]) * s) / length,
      leg.start[1] + ((leg.end[1] - leg.start[1]) * s) / length,
    ]
    return { kind: 'line', start: at(from), end: at(to) }
  }
  if (leg.kind === 'arc') {
    const span = leg.to - leg.from
    return { kind: 'arc', radius: leg.radius, from: leg.from + (span * from) / length, to: leg.from + (span * to) / length }
  }
  // Polyline: keep the points between `from` and `to`, cutting the first and last segments.
  const points: [number, number][] = []
  let walked = 0
  for (let i = 1; i < leg.points.length; i++) {
    const a = leg.points[i - 1]
    const b = leg.points[i]
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1])
    const point = (s: number): [number, number] => {
      const t = segment === 0 ? 0 : (s - walked) / segment
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    if (points.length === 0 && from <= walked + segment) points.push(point(Math.max(from, walked)))
    if (points.length > 0) {
      if (to <= walked + segment) {
        points.push(point(to))
        break
      }
      points.push(b)
    }
    walked += segment
  }
  if (points.length < 2) points.push(points[0] ?? leg.points[leg.points.length - 1])
  return { kind: 'polyline', points }
}

/**
 * The pieces of one row of a section. Without a tribune, each leg is one piece of the
 * section's zone. With a tribune (straight sides: one leg per row), the leg is cut in three:
 * the section's zone, an aisle, the tribune in the middle, an aisle, the section's zone again.
 */
export function zoneLegs(legs: readonly SeatLeg[], seating: SectionSeating): ZoneLeg[] {
  const zone = sectionZone(seating)
  const plain = (leg: SeatLeg): ZoneLeg => ({ leg, zone, seatWidth: ZONE_SEAT_WIDTH[zone] })
  if (!seating.tribune || legs.length !== 1) return legs.map(plain)
  const leg = legs[0]
  const length = legLength(leg)
  const width = Math.min(seating.tribune.width, length)
  const tribuneStart = (length - width) / 2
  const sideLength = Math.max(0, tribuneStart - AISLE_WIDTH)
  return [
    plain(subLeg(leg, 0, sideLength)),
    { leg: subLeg(leg, tribuneStart, tribuneStart + width), zone: 'tribune', seatWidth: ZONE_SEAT_WIDTH.tribune },
    plain(subLeg(leg, length - sideLength, length)),
  ]
}
