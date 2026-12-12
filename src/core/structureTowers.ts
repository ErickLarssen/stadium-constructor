// Structural towers (phase 17, step 2): four tall towers outside the corners of the stadium that
// hold up the roof, with steel beams from their tops to it (inspiration: classic Italian stadiums,
// where the spiral ramps wind around the towers). Pure functions: no React, no three.js.
//
//   seen from above (one corner)                     seen from the side
//                                                      ┌┐━━━━━━━━━━━ beam
//        stand ╲          ╭─╮                          ││        ╲━━━ roof
//               ╲   ...  │●│ <- tower, where the       ││         ╲
//                ●       ╰─╯    helical ramp (phase    ││ <- tower (10 m over the stadium)
//              corner          14) is centered          ││
//
// The tower stands on the diagonal of the corner, centered where the helical ramp of phase 14 is
// (rampCenter): with ramps, the ramp winds around it. It needs a roof somewhere (it is there to hold it up).

import { exitAnchors } from './exitAnchors'
import { placementBoxWall, SIDE_PLACEMENTS } from './boxWall'
import { RAMP_INNER_RADIUS, rampCenter } from './exitRamps'
import { cross, pointAtFraction, type Vec3 } from './meshBuilder'
import { roofLook } from './catalog/roofs'
import { roofSeatAt, roofTopHeight, stadiumRoofSpans } from './roofGeometry'
import { roofWarp, warpRise } from './roofShape'
import { samePlacement } from './screens'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierTopHeight, tierVersions } from './tierLayout'

/** Radius of a tower (it fits inside the empty middle of the helical ramp). */
export const TOWER_RADIUS = 3.5
/** The top of a tower is this much higher than the highest point of the stadium. */
export const TOWER_OVER_STADIUM = 10
/** Side of the square section of the steel beams to the roof. */
export const BEAM_SIZE = 0.6
/** Lattice towers: one ring of bars every LATTICE_LEVEL meters; legs and bars thickness. */
export const LATTICE_LEVEL = 6
const LEG = 0.5
const LATTICE_BAR = 0.25
/** A beam to a side reaches it this far along it from the corner end (fraction of its length). */
const SIDE_BEAM_FRACTION = 0.12

type TowersSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'> & Partial<Pick<StadiumSpec, 'towers' | 'facade'>>

export interface StructureTower {
  x: number
  z: number
  /** Height of the top of the tower. */
  height: number
  /** Beams from the top of the tower to the roof: [start, end] (world). */
  beams: [Vec3, Vec3][]
}

/** Why the towers can not be built: no roof anywhere (nothing to hold up). */
export function towersBlocker(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): 'roof' | null {
  return stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec)).length > 0 ? null : 'roof'
}

/** Highest point of the stadium: the top of the stands and of the roof. */
export function stadiumTop(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): number {
  const tiers = resolveTiers(spec.tiers)
  const layout = resolvePlanLayout(spec)
  // "Paredões de camarotes" (phase 26) count as stands.
  const walls = SIDE_PLACEMENTS.map((placement) => placementBoxWall(tiers, placement, layout)?.top ?? 0)
  const stands = Math.max(0, ...walls, ...tiers.flatMap(tierVersions).map((tier) => tierTopHeight(tier)))
  const spans = stadiumRoofSpans(tiers, spec.roof, layout)
  const warp = roofWarp(spec)
  return Math.max(stands, ...spans.map(({ span }) => roofTopHeight(span, roofLook(spec.roof)) + (warp ? warpRise(warp, span) : 0)))
}

/** The sides and the corner that meet at the corner (sx, sz) of the field. */
function cornerPlacements(sx: number, sz: number): SectionPlacement[] {
  const corner = sx > 0 ? (sz > 0 ? 'ne' : 'nw') : sz > 0 ? 'se' : 'sw'
  return [
    { kind: 'side', side: sx > 0 ? 'north' : 'south' },
    { kind: 'side', side: sz > 0 ? 'east' : 'west' },
    { kind: 'corner', corner },
  ]
}

/** Where the towers are, how tall, and their beams (none without the towers block or a roof). */
export function structureTowers(spec: TowersSpec): StructureTower[] {
  if (!spec.towers || towersBlocker(spec)) return []
  const layout = resolvePlanLayout(spec)
  const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
  const warp = roofWarp(spec)
  const height = stadiumTop(spec) + TOWER_OVER_STADIUM
  return exitAnchors(spec, 0).map((anchor) => {
    const [x, z] = rampCenter(anchor)
    const beams: [Vec3, Vec3][] = []
    for (const placement of cornerPlacements(Math.sign(anchor.x), Math.sign(anchor.z))) {
      const span = spans.find((s) => samePlacement(s.placement, placement))?.span
      if (!span) continue
      // On top of the roof, halfway between its front and back edges.
      const d = (span.dFront + span.dBack) / 2
      const transform = sectionTransform(placement, spec.field)
      const path = sectionPlan(placement, layout, spec.field).path(d)
      const world = (fraction: number): Vec3 => {
        const [px, pz] = pointAtFraction(path, fraction).point
        const point = applyTransform(transform, [px, roofSeatAt(span, roofLook(spec.roof), d), pz])
        return warp ? warp.over(span).move(point) : point
      }
      let end: Vec3
      if (placement.kind === 'corner') end = world(0.5)
      else {
        // The end of the side nearer to this corner.
        const a = world(SIDE_BEAM_FRACTION)
        const b = world(1 - SIDE_BEAM_FRACTION)
        end = Math.hypot(a[0] - x, a[2] - z) < Math.hypot(b[0] - x, b[2] - z) ? a : b
      }
      // The beam leaves the tower from its side facing the roof point.
      const toward = Math.atan2(end[2] - z, end[0] - x)
      beams.push([[x + Math.cos(toward) * TOWER_RADIUS, height - BEAM_SIZE, z + Math.sin(toward) * TOWER_RADIUS], end])
    }
    return { x, z, height, beams }
  })
}

/** A unit box from p to q, `size` thick. Works at any angle. */
function writeBar(out: number[], p: Vec3, q: Vec3, size: number) {
  const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  const length = Math.hypot(...d) || 1
  const unit: Vec3 = [d[0] / length, d[1] / length, d[2] / length]
  let side = cross(unit, [0, 1, 0])
  if (Math.hypot(...side) < 1e-6) side = [1, 0, 0]
  const sideLength = Math.hypot(...side)
  side = [side[0] / sideLength, side[1] / sideLength, side[2] / sideLength]
  const third = cross(side, unit)
  out.push(side[0] * size, side[1] * size, side[2] * size, 0, d[0], d[1], d[2], 0, third[0] * size, third[1] * size, third[2] * size, 0)
  out.push((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1)
}

export interface StructureTowerParts {
  towers: StructureTower[]
  /** Concrete towers: unit cylinders (radius 0.5, height 1, centered), scaled. */
  cylinders: Float32Array
  /** Lattice bars and beams: unit boxes. */
  bars: Float32Array
}

/** Everything to draw the towers. */
export function buildStructureTowers(spec: TowersSpec): StructureTowerParts {
  const towers = structureTowers(spec)
  const cylinders: number[] = []
  const bars: number[] = []
  for (const { x, z, height, beams } of towers) {
    if (spec.towers?.style === 'concrete') {
      const r = TOWER_RADIUS * 2
      cylinders.push(r, 0, 0, 0, 0, height, 0, 0, 0, 0, r, 0, x, height / 2, z, 1)
    } else {
      // Four legs at the corners of a square, a ring of bars every LATTICE_LEVEL and an X on each face.
      const half = TOWER_RADIUS * 0.75
      const legs: [number, number][] = [
        [x + half, z + half],
        [x - half, z + half],
        [x - half, z - half],
        [x + half, z - half],
      ]
      for (const [lx, lz] of legs) writeBar(bars, [lx, 0, lz], [lx, height, lz], LEG)
      const levels = Math.max(1, Math.round(height / LATTICE_LEVEL))
      for (let level = 0; level <= levels; level++) {
        const y = (height * level) / levels
        const next = (height * (level + 1)) / levels
        for (let i = 0; i < 4; i++) {
          const [ax, az] = legs[i]
          const [bx, bz] = legs[(i + 1) % 4]
          writeBar(bars, [ax, y, az], [bx, y, bz], LATTICE_BAR)
          if (level < levels) {
            writeBar(bars, [ax, y, az], [bx, next, bz], LATTICE_BAR)
            writeBar(bars, [bx, y, bz], [ax, next, az], LATTICE_BAR)
          }
        }
      }
    }
    for (const [p, q] of beams) writeBar(bars, p, q, BEAM_SIZE)
  }
  return { towers, cylinders: new Float32Array(cylinders), bars: new Float32Array(bars) }
}

/** The tower fits inside the empty middle of the helical ramp. */
export const FITS_IN_RAMP = TOWER_RADIUS < RAMP_INNER_RADIUS
