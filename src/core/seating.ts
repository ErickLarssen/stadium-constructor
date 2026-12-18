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
import type { PlanPoint } from './meshBuilder'
import { legLength, type SeatLeg } from './sectionPlan'
import type { SeatModel, Section } from './spec'

/** Where a seat is: a popular sector, a VIP sector, the tribuna de honra or a standing sector. */
export type SeatZone = 'popular' | 'vip' | 'tribune' | 'standing'

/** Width taken by one seat along a row, per zone. */
export const ZONE_SEAT_WIDTH: Record<SeatZone, number> = {
  popular: SEAT_WIDTH,
  vip: 0.6,
  tribune: 0.75,
  // Standing (phase 27, step 4): laid out like popular seats, so its aisles line up with them.
  standing: SEAT_WIDTH,
}

/** REFERENCIAS.md §1 "Densidade em pé": at most 47 people per 10 m² of standing area (Green Guide 2.9). */
export const STANDING_DENSITY = 4.7

/**
 * People one "seat place" of a standing sector holds: its share of the step (seat width × step
 * depth) at STANDING_DENSITY. With 0.80 m steps, about 1.9.
 */
export function standingPerPlace(rowDepth: number): number {
  return SEAT_WIDTH * rowDepth * STANDING_DENSITY
}

/** People on a stretch of a standing row with `places` seat places (whole people only). */
export function standingPeople(places: number, rowDepth: number): number {
  return Math.floor(places * standingPerPlace(rowDepth) + 1e-9)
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
  // Never drawn (a standing sector has rails, not seats; see seatLayout.ts planStandingRails).
  standing: 'simple',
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
  return seating.seating === 'vip' ? 'vip' : seating.seating === 'standing' ? 'standing' : 'popular'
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
    const push = (s: number) => {
      const t = segment === 0 ? 0 : (s - walked) / segment
      points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
    if (points.length === 0 && from <= walked + segment) push(Math.max(from, walked))
    if (points.length > 0) {
      if (to <= walked + segment) {
        push(to)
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
 * A stretch of some rows of a section left without seats: rows whose middle is between `from` and
 * `to` meters from the field line.
 * Phase 11: the TV booths take the back rows in the middle (broadcastGap, to = Infinity).
 * Phase 13: the dressing-room tunnel takes the front rows (tunnelGap, from = -Infinity).
 * Phase 18: a substitutes' bench in the stand takes the front rows away from the middle.
 * A gap never cuts the row in pieces (that would move its aisles): the row is laid out whole and
 * only the seats in the stretch are left out (rowPieces gives them as `drops`). Phase 27, step 1:
 * the TV booths too (before, their rows were cut and their aisles left the line of the rows in front).
 */
export interface RowGap {
  from: number
  to: number
  /** The part of the row whose plan x (local frame of the section) is in [x[0], x[1]]. */
  x?: readonly [number, number]
  /**
   * Gap along a line (the dressing-room tunnel trench): the part of the row closer than `half`
   * meters to the plan line through a and b. Like `x`, it never cuts the row: the seats are only
   * dropped, so the aisles of the row stay lined up with the rows behind.
   */
  line?: { a: PlanPoint; b: PlanPoint; half: number }
  /**
   * Phase 35: gap on a corner arc, between two angles θ (same θ as the arc legs). Like `x`, it only
   * drops seats, so the aisles stay lined up with the rows around (the new lower ring cut by the oval).
   */
  angle?: readonly [number, number]
}

/** Where a leg is closer than `half` to the line through a and b: [from, to] meters along the leg, or null. */
export function legSpanNearLine(leg: SeatLeg, line: { a: PlanPoint; b: PlanPoint; half: number }, pointAt: (s: number) => { x: number; z: number }): [number, number] | null {
  const dx = line.b[0] - line.a[0]
  const dz = line.b[1] - line.a[1]
  const size = Math.hypot(dx, dz) || 1
  const distance = (x: number, z: number) => Math.abs(((x - line.a[0]) * dz - (z - line.a[1]) * dx) / size)
  const length = legLength(leg)
  const step = 0.05
  let from = Infinity
  let to = -Infinity
  for (let s = 0; s <= length + 1e-9; s += step) {
    const p = pointAt(Math.min(s, length))
    if (distance(p.x, p.z) <= line.half) {
      from = Math.min(from, s)
      to = Math.max(to, s)
    }
  }
  return to > from ? [Math.max(0, from - step / 2), Math.min(length, to + step / 2)] : null
}

/**
 * Where a leg is inside the plan-x stretch [x0, x1]: [from, to] meters along the leg, or null if
 * it never is. Straight legs and polylines only (sides); arcs (corners) never have such gaps.
 */
export function legSpanAtX(leg: SeatLeg, x0: number, x1: number): [number, number] | null {
  const points = leg.kind === 'line' ? [leg.start, leg.end] : leg.kind === 'polyline' ? leg.points : []
  let walked = 0
  let from = Infinity
  let to = -Infinity
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1])
    // The part of this segment with x inside [x0, x1], as fractions of it.
    let t0 = 0
    let t1 = 1
    const dx = b[0] - a[0]
    if (Math.abs(dx) < 1e-12) {
      if (a[0] < x0 || a[0] > x1) t1 = -1
    } else {
      const ta = (x0 - a[0]) / dx
      const tb = (x1 - a[0]) / dx
      t0 = Math.max(0, Math.min(ta, tb))
      t1 = Math.min(1, Math.max(ta, tb))
    }
    if (t1 >= t0 && segment > 0) {
      from = Math.min(from, walked + t0 * segment)
      to = Math.max(to, walked + t1 * segment)
    }
    walked += segment
  }
  return to > from ? [from, to] : null
}

/** The seating choices of a section plus the gaps of its rows. */
export type SeatingWithGaps = SectionSeating & { gaps?: readonly RowGap[] }

/**
 * The pieces of one row of a section.
 * Without a tribune, each leg is one piece of the section zone.
 * With a tribune (straight sides: one leg per row), the leg is cut in three:
 * the section zone, an aisle, the tribune in the middle, an aisle, the section zone again.
 * Gaps (TV booths, tunnel, benches) never cut a row: see RowGap.
 */
export function zoneLegs(legs: readonly SeatLeg[], seating: SectionSeating): ZoneLeg[] {
  const zone = sectionZone(seating)
  const plain = (leg: SeatLeg): ZoneLeg => ({ leg, zone, seatWidth: ZONE_SEAT_WIDTH[zone] })
  if (!seating.tribune || legs.length !== 1) return legs.map(plain)
  const leg = legs[0]
  const length = legLength(leg)

  // The row as ranges along the leg (meters from its start), each with its zone.
  const width = Math.min(seating.tribune.width, length)
  const tribuneStart = (length - width) / 2
  const sideLength = Math.max(0, tribuneStart - AISLE_WIDTH)
  const ranges: { from: number; to: number; zone: SeatZone }[] = [
    { from: 0, to: sideLength, zone },
    { from: tribuneStart, to: tribuneStart + width, zone: 'tribune' },
    { from: length - sideLength, to: length, zone },
  ]
  return ranges
    .filter((range) => range.to - range.from > 1e-9)
    .map((range) => ({ leg: subLeg(leg, range.from, range.to), zone: range.zone, seatWidth: ZONE_SEAT_WIDTH[range.zone] }))
}
