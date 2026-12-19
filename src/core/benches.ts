// Substitutes' benches (phase 18, step 1): where the two benches and their technical areas go,
// the limits of their distance to the halfway line, and the rules they must follow. Pure
// functions: no React, no three.js. Drawing comes in the next steps.
//
//   seen from above, west side (world z < 0 is outward; the field is above the touchline)
//
//            field                     halfway line                     field
//   ─────────────────────────────────────────┼───────────────────────────────────── touchline
//              <- 1 m ->                      │                      <- 1 m ->
//        ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐               │               ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  <- technical area:
//        ┆  1 m [ seats  ] 1 m ┆<- distance ->│<- distance -> ┆ 1 m [  seats ] 1 m  ┆     front 1 m from the
//        └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘               │               └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘     touchline (IFAB Law 3)
//   ═════════════════════════════ first row of the lower tier ═════════════════════════
//
// The two benches are mirror images across the halfway line (x = 0), on the main side (west,
// the side of the TV booths and the tunnel). The spec stores one set of measures.

import { TUNNEL_OPENING } from './adBoards'
import { type PlanPoint } from './meshBuilder'
import { activeFrontRing, hasTrack } from './ovalLayout'
import { TRACK_INNER_RADIUS } from './track'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierAt } from './tierLayout'

export type Benches = NonNullable<StadiumSpec['benches']>
export type BenchStyle = Benches['style']

/** Seats per bench. */
export const MIN_BENCH_SEATS = 6
export const MAX_BENCH_SEATS = 25
/** Width of one bench seat (along the touchline). */
export const BENCH_SEAT_WIDTH = 0.55
/** The technical area goes this far beyond the seats on each side (IFAB Law 3). */
export const AREA_SIDE = 1
/** The front of the technical area is this far from the touchline (IFAB Law 3). */
export const AREA_TOUCHLINE_GAP = 1
/** The two technical areas are at least this far apart. */
export const MIN_AREA_GAP = 1
/** The technical area ends at least this far from the goal line (away from the corner flag). */
export const CORNER_CLEARANCE = 10
/**
 * Pitch-level bench: the front of its floor is BENCH_TOUCHLINE from the touchline (FIFA Football
 * Stadiums Guidelines 5.3.4: benches between 5 and 8 m from the field of play; changed from 2.5 m
 * on 2026-12-07, so the dashed sides of the technical area are about 4 m long), so this much room
 * in front of it inside the area; then its depth (seats and cover) and a gap behind.
 */
export const BENCH_TOUCHLINE = 5
export const BENCH_FRONT_SPACE = BENCH_TOUCHLINE - AREA_TOUCHLINE_GAP
export const BENCH_DEPTH = 2
export const BENCH_BACK_CLEARANCE = 0.3
/** Room a pitch-level or sunken bench needs between the touchline and the first row of the stand. */
export const PITCH_BENCH_ROOM = AREA_TOUCHLINE_GAP + BENCH_FRONT_SPACE + BENCH_DEPTH + BENCH_BACK_CLEARANCE

/**
 * With the athletics track (decision of 2026-12-06, inspired by stadiums where the benches sit by
 * the pitch in front of the track): pitch-level and sunken benches get a compact version in the
 * strip between the touchline and the first lane, from COMPACT_BENCH_FRONT, COMPACT_BENCH_DEPTH
 * deep, at least TRACK_BENCH_CLEARANCE from the track.
 */
export const COMPACT_BENCH_FRONT = AREA_TOUCHLINE_GAP + 0.1
export const COMPACT_BENCH_DEPTH = 1.3
export const TRACK_BENCH_CLEARANCE = 0.1

/** Free room between the touchline and the inner edge of the athletics track (on the straights). */
export function trackRoom(field: Pick<StadiumSpec['field'], 'width'>): number {
  return TRACK_INNER_RADIUS - field.width / 2
}

/** The strip of a pitch-level or sunken bench (meters out from the touchline); compact with the track. */
export function benchStrip(spec: Pick<StadiumSpec, 'layout'>): { front: number; back: number; compact: boolean } {
  if (hasTrack(spec)) return { front: COMPACT_BENCH_FRONT, back: COMPACT_BENCH_FRONT + COMPACT_BENCH_DEPTH, compact: true }
  const front = AREA_TOUCHLINE_GAP + BENCH_FRONT_SPACE
  return { front, back: front + BENCH_DEPTH, compact: false }
}

/** In the stand (step 4): the bench takes this many front rows of the lower tier, with a low concrete wall at each end. */
export const STAND_BENCH_ROWS = 3
export const STAND_BENCH_WALL = 0.2

/** What the panel turns on (step 2): pitch level, 14 shell seats, 6 m from the halfway line. */
export const DEFAULT_BENCHES: Benches = { style: 'pitch', seats: 14, seatModel: 'shell', distance: 6 }

type BenchSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>

/** Seats in one row of a bench: all of them, or split over STAND_BENCH_ROWS rows in the stand. */
export function rowSeats(benches: Pick<Benches, 'style' | 'seats'>): number {
  return benches.style === 'stand' ? Math.ceil(benches.seats / STAND_BENCH_ROWS) : benches.seats
}

/** Length of one row of seats of a bench (`seats` = seats in that row, see rowSeats). */
export function benchLength(seats: number): number {
  return seats * BENCH_SEAT_WIDTH
}

/** Length of one technical area (a row of `seats` seats plus AREA_SIDE on each side). */
export function areaLength(seats: number): number {
  return benchLength(seats) + 2 * AREA_SIDE
}

/** The lower tier (resolved) with a built west side, or undefined. */
export function westLowerTier(spec: BenchSpec) {
  const layout = resolvePlanLayout(spec)
  return resolveTiers(spec.tiers).find(
    (tier) => tier.level === 0 && tier.sections.some((s) => isSectionBuilt(s, layout) && s.placement.kind === 'side' && s.placement.side === 'west'),
  )
}

/** Whether the tunnel comes out in the middle of the west side. */
function sideTunnel(spec: Pick<StadiumSpec, 'tiers'>): boolean {
  return spec.tiers.some((tier) => tier.level === 0 && tier.tunnel?.position === 'side')
}

/** Width of the tribuna de honra in the middle of the west side of the lower tier (0 = none). */
export function westTribuneWidth(spec: BenchSpec): number {
  const tier = westLowerTier(spec)
  const section = tier?.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')
  return section?.tribune?.width ?? 0
}

export interface DistanceLimits {
  min: number
  max: number
  /** Why the minimum is what it is. */
  minReason: 'areas' | 'tunnel'
}

/**
 * The allowed distance from the halfway line to the inner end of each technical area: far enough
 * that the two areas do not touch (and clear of the tunnel mouth, when it comes out on this side),
 * close enough that the area ends CORNER_CLEARANCE before the goal line.
 */
export function distanceLimits(spec: Pick<StadiumSpec, 'tiers' | 'field'>, seats: number): DistanceLimits {
  const areas = MIN_AREA_GAP / 2
  const tunnel = sideTunnel(spec) ? TUNNEL_OPENING / 2 : 0
  return {
    min: Math.max(areas, tunnel),
    max: spec.field.length / 2 - CORNER_CLEARANCE - areaLength(seats),
    minReason: tunnel > areas ? 'tunnel' : 'areas',
  }
}

/** A rectangle on the ground (world): x along the touchline, z outward (z < 0 on the west side). */
export interface GroundRect {
  xMin: number
  xMax: number
  /** The edge nearer to the field (larger z) and the farther one. */
  zNear: number
  zFar: number
}

export interface BenchPlace {
  /** Which half of the field it is in: +1 = north (x > 0), -1 = south. */
  half: 1 | -1
  /** Where the seats go along the touchline (world x). */
  xMin: number
  xMax: number
  /** The technical area (IFAB Law 3), marked with a dashed white line. */
  area: GroundRect
}

/**
 * The two benches (north half first). The technical area reaches from AREA_TOUCHLINE_GAP outside
 * the touchline back to the bench (or to the first row of the stand, in the 'stand' style).
 */
export function benchPlaces(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>): BenchPlace[] {
  const benches = spec.benches
  if (!benches) return []
  const touchline = -spec.field.width / 2
  const inner = benches.distance
  const outer = inner + areaLength(rowSeats(benches))
  // In the stand the area reaches the first row; with the athletics track, only the inner edge of the
  // track (it is not marked across the lanes).
  const stand = Math.min(standFront(spec, inner, outer), hasTrack(spec) ? TRACK_INNER_RADIUS - spec.field.width / 2 : Infinity)
  const back = benches.style === 'stand' ? Math.max(AREA_TOUCHLINE_GAP + 0.5, stand) : benchStrip(spec).back
  return ([1, -1] as const).map((half) => {
    const [xMin, xMax] = half === 1 ? [inner, outer] : [-outer, -inner]
    return {
      half,
      xMin: xMin + AREA_SIDE,
      xMax: xMax - AREA_SIDE,
      area: { xMin, xMax, zNear: touchline - AREA_TOUCHLINE_GAP, zFar: touchline - back },
    }
  })
}

/** Distance from the touchline to the first row of the west lower tier (smallest over |x| in [from, to]); Infinity without one. */
export function standFront(spec: BenchSpec, from: number, to: number): number {
  const tier = westLowerTier(spec)
  if (!tier) return Infinity
  // Phases 35 and 42: with the remodeled lower ring, its first row (straight along the touchline) is the front.
  const ring = activeFrontRing(spec)
  if (ring) return Math.max(spec.field.runoff, ring.sideSetback ?? tier.setback)
  const placement = { kind: 'side', side: 'west' } as const
  const transform = sectionTransform(placement, spec.field)
  const path = sectionPlan(placement, resolvePlanLayout(spec), spec.field)
    .path(tierAt(tier, placement).setback)
    .map((p: PlanPoint) => applyTransform(transform, [p[0], 0, p[1]]))
  // The first row as z(x), sampled over both halves (the side may not be symmetric in every shape).
  const zAt = (x: number): number => {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, , az] = path[i]
      const [bx, , bz] = path[i + 1]
      if ((x - ax) * (x - bx) <= 0 && ax !== bx) return az + ((bz - az) * (x - ax)) / (bx - ax)
    }
    // Outside the side: the nearer end.
    const nearest = path.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))
    return nearest[2]
  }
  let nearest = Infinity
  const samples = 16
  for (const sign of [1, -1]) {
    for (let k = 0; k <= samples; k++) {
      const x = sign * (from + ((to - from) * k) / samples)
      nearest = Math.min(nearest, -zAt(x) - spec.field.width / 2)
    }
  }
  return nearest
}

/** What is wrong with the benches (messages in Portuguese, for the panel and the validation). Empty = fine. */
export function benchIssues(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>): string[] {
  const benches = spec.benches
  if (!benches) return []
  const issues: string[] = []
  const limits = distanceLimits(spec, rowSeats(benches))
  const meters = (value: number) => `${Math.round(value * 10) / 10}`.replace('.', ',')
  if (limits.max < limits.min) {
    issues.push('Os bancos não cabem na lateral: diminua o número de assentos.')
  } else if (benches.distance < limits.min || benches.distance > limits.max) {
    issues.push(`A distância dos bancos à linha do meio deve ficar entre ${meters(limits.min)} m e ${meters(limits.max)} m.`)
  }
  // Clearer than the distance message alone: the tunnel comes out in the middle of the west side.
  if (limits.minReason === 'tunnel' && benches.distance < limits.min) {
    issues.push('Os bancos não podem invadir a saída do túnel de vestiário.')
  }
  const inner = benches.distance
  const outer = inner + areaLength(rowSeats(benches))
  if (benches.style !== 'stand') {
    // With the athletics track: the compact version, between the touchline and the first lane.
    if (hasTrack(spec)) {
      if (trackRoom(spec.field) < benchStrip(spec).back + TRACK_BENCH_CLEARANCE - 1e-9) {
        issues.push('Com a pista de atletismo, não sobra espaço para os bancos entre o gramado e a pista: diminua a largura do campo.')
      }
    } else if (standFront(spec, inner, outer) < PITCH_BENCH_ROOM) {
      const name = benches.style === 'pitch' ? 'Os bancos no nível do campo' : 'Os bancos afundados'
      issues.push(`${name} precisam de ${meters(PITCH_BENCH_ROOM)} m entre a linha lateral e a primeira fileira: afaste o anel inferior do campo.`)
    }
  }
  if (benches.style === 'stand') {
    if (activeFrontRing(spec)) {
      issues.push('Com a arquibancada nova junto ao campo (sem pista), os bancos ficam no nível do campo ou afundados.')
    } else if (!westLowerTier(spec)) {
      issues.push('Os bancos na arquibancada precisam do anel inferior construído no lado oeste.')
    } else if (inner < westTribuneWidth(spec) / 2) {
      issues.push('Os bancos na arquibancada não podem invadir a tribuna de honra.')
    }
  }
  return issues
}

/**
 * In the stand: the stretch of |world x| each bench takes out of the front rows of the west lower
 * tier (its seats and a wall at each end), and how many rows. Undefined for the other styles.
 */
export interface StandBenchCut {
  inner: number
  outer: number
  rows: number
}
export function standBenchCut(benches: Benches | undefined): StandBenchCut | undefined {
  if (benches?.style !== 'stand') return undefined
  const inner = benches.distance + AREA_SIDE - STAND_BENCH_WALL
  return { inner, outer: inner + benchLength(rowSeats(benches)) + 2 * STAND_BENCH_WALL, rows: STAND_BENCH_ROWS }
}

/** The stretches of the west touchline (x from, to) the ad boards leave free: the technical areas. */
export function benchOpenings(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>): [number, number][] {
  return benchPlaces(spec).map((place) => [place.area.xMin, place.area.xMax])
}

/**
 * The stadium with its benches kept valid after an edit: the distance is moved inside its limits;
 * if the benches still break a rule (no room, no lower tier, the tribune...), they are taken out.
 * `dropped` says why, for the panel (null = nothing was taken out).
 */
export function withFittedBenches<T extends Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>>(spec: T): { spec: T; dropped: string | null } {
  const benches = spec.benches
  if (!benches) return { spec, dropped: null }
  const { min, max } = distanceLimits(spec, rowSeats(benches))
  const distance = Math.min(max, Math.max(min, benches.distance))
  const fitted = distance === benches.distance ? spec : { ...spec, benches: { ...benches, distance } }
  const issues = max < min ? benchIssues(spec) : benchIssues(fitted)
  if (issues.length === 0) return { spec: fitted, dropped: null }
  const { benches: _gone, ...rest } = spec
  return { spec: rest as T, dropped: issues[0] }
}

/** The benches the panel turns on in a style (DEFAULT_BENCHES with the distance inside its limits), or why they can not be. */
export function benchesToTurnOn(
  spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>,
  style: BenchStyle = DEFAULT_BENCHES.style,
): { benches: Benches | null; reason: string | null } {
  const { spec: fitted, dropped } = withFittedBenches({ ...spec, benches: { ...DEFAULT_BENCHES, style } })
  return { benches: fitted.benches ?? null, reason: dropped }
}
