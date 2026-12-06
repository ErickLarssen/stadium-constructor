// Floodlights (phase 16, step 2): four tall towers outside the corners of the stadium, each with
// a head full of lamps aimed at the field. Pure functions: no React, no three.js.
//
//   seen from above (one corner)                 seen from the side
//                                                      ┌──┐ <- head, lamps on the face
//        stand ╲                                       │  │    that looks at the field
//               ╲  exit stairs / ramp                  └┬─┘
//                ●    ...    ▣ <- floodlight tower      │   <- mast (taller than the stadium)
//                <-- FLOODLIGHT_CLEARANCE -->           │
//
// The tower stands on the diagonal of the corner, FLOODLIGHT_CLEARANCE beyond the outer edge of
// the stand: past the exit stairs and ramps of phase 14 (they never touch). Without stands in a
// corner, it stands FIELD_CLEARANCE beyond the corner of the field.

import { exitAnchors, TOWER_GAP } from './exitStairs'
import { RAMP_OUTER_RADIUS } from './exitRamps'
import { cross, type Vec3 } from './meshBuilder'
import { roofTopHeight, stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import type { StadiumSpec } from './spec'
import { resolveTiers, tierTopHeight } from './tierLayout'

/** Distance from the outer edge of the stand to the tower: beyond the widest exit (the ramp). */
export const FLOODLIGHT_CLEARANCE = TOWER_GAP + 2 * RAMP_OUTER_RADIUS + 4.5
/** Distance from the corner of the field to the tower when there is no stand in that corner. */
export const FIELD_CLEARANCE = 15
/** The mast is at least this tall, and this much taller than the top of the stadium. */
export const MIN_MAST_HEIGHT = 40
export const MAST_OVER_STADIUM = 15
/** Size of the head (the panel of lamps) and of the mast. */
export const HEAD_WIDTH = 14
export const HEAD_HEIGHT = 7
const HEAD_DEPTH = 0.8
const MAST = 1.4
/** Lamps on the face of each head: rows × columns. */
export const LAMP_ROWS = 4
export const LAMP_COLUMNS = 8
const LAMP_SIZE = 1.25
const LAMP_DEPTH = 0.15

type LightingSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'lighting'>

export interface FloodlightTower {
  /** Foot of the mast (world). */
  x: number
  z: number
  /** Center of the head (world). */
  head: Vec3
  /** Unit vector the lamps look along (toward the field). */
  aim: Vec3
  /** Half-angle (radians) of the cone of light: it covers the field and the stands, no more. */
  spread: number
}

/** Extra angle of the cone of light past the farthest point it must reach. */
export const SPREAD_MARGIN = (5 * Math.PI) / 180

export interface Floodlights {
  towers: FloodlightTower[]
  /** Masts and head frames: unit-box matrices (world). */
  steel: Float32Array
  /** Lamps: unit-box matrices (world). */
  lamps: Float32Array
  /** Center of the front of every lamp (world, x y z after each other): where the glow goes. */
  glows: Float32Array
}

/** Highest point of the stadium: the top of the stands and of the roof. */
export function stadiumTop(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): number {
  const tiers = resolveTiers(spec.tiers)
  const stands = Math.max(0, ...tiers.map((tier) => tierTopHeight(tier)))
  const spans = stadiumRoofSpans(tiers, spec.roof, resolvePlanLayout(spec))
  return Math.max(stands, ...spans.map(({ span }) => roofTopHeight(span, spec.roof.style)))
}

/** Where the four towers stand (world x, z), in the order ne, se, sw, nw. */
export function towerFeet(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>): [number, number][] {
  const anchors = exitAnchors(spec, 0)
  const { length, width } = spec.field
  const size = Math.hypot(length, width)
  return (
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const
  ).map(([sx, sz]) => {
    const anchor = anchors.find((a) => Math.sign(a.x) === sx && Math.sign(a.z) === sz)
    if (anchor) return [anchor.x + anchor.ux * FLOODLIGHT_CLEARANCE, anchor.z + anchor.uz * FLOODLIGHT_CLEARANCE]
    const ux = (sx * length) / size
    const uz = (sz * width) / size
    return [(sx * length) / 2 + ux * FIELD_CLEARANCE, (sz * width) / 2 + uz * FIELD_CLEARANCE]
  })
}

const normalize = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}

/** A unit box with its axes along `right`, `up` and `normal` (scaled by w, h, d) at `center`. */
function writeBox(out: number[], center: Vec3, right: Vec3, up: Vec3, normal: Vec3, w: number, h: number, d: number) {
  out.push(right[0] * w, right[1] * w, right[2] * w, 0, up[0] * h, up[1] * h, up[2] * h, 0)
  out.push(normal[0] * d, normal[1] * d, normal[2] * d, 0, center[0], center[1], center[2], 1)
}

/** The floodlight towers of a stadium (none unless `lighting.floodlights` is 'towers'). */
export function buildFloodlights(spec: LightingSpec): Floodlights {
  const towers: FloodlightTower[] = []
  const steel: number[] = []
  const lamps: number[] = []
  const glows: number[] = []
  if (spec.lighting?.floodlights !== 'towers') return { towers, steel: new Float32Array(), lamps: new Float32Array(), glows: new Float32Array() }
  const height = Math.max(MIN_MAST_HEIGHT, stadiumTop(spec) + MAST_OVER_STADIUM)
  // What the light must reach: the corners of the field and the outer corners of the stands.
  const { length, width } = spec.field
  const targets: Vec3[] = [
    ...[1, -1].flatMap((sx) => [1, -1].map((sz): Vec3 => [(sx * length) / 2, 0, (sz * width) / 2])),
    ...exitAnchors(spec, 0).map((anchor): Vec3 => [anchor.x, 0, anchor.z]),
  ]
  for (const [x, z] of towerFeet(spec)) {
    const head: Vec3 = [x, height, z]
    // The lamps look at the center of the field.
    const aim = normalize([-x, -height, -z])
    const right = normalize(cross([0, 1, 0], aim))
    const up = cross(aim, right)
    const spread =
      Math.max(...targets.map((p) => Math.acos(Math.min(1, normalize([p[0] - x, p[1] - height, p[2] - z]).reduce((sum, v, i) => sum + v * aim[i], 0))))) +
      SPREAD_MARGIN
    towers.push({ x, z, head, aim, spread })
    // Mast up to the bottom of the head, and the frame of the head.
    writeBox(steel, [x, (height - HEAD_HEIGHT / 2) / 2, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], MAST, height - HEAD_HEIGHT / 2, MAST)
    writeBox(steel, head, right, up, aim, HEAD_WIDTH, HEAD_HEIGHT, HEAD_DEPTH)
    // Lamps on the front face (the one looking at the field).
    const front = HEAD_DEPTH / 2 + LAMP_DEPTH / 2
    for (let row = 0; row < LAMP_ROWS; row++) {
      for (let column = 0; column < LAMP_COLUMNS; column++) {
        const a = ((column + 0.5) / LAMP_COLUMNS - 0.5) * (HEAD_WIDTH - 1)
        const b = ((row + 0.5) / LAMP_ROWS - 0.5) * (HEAD_HEIGHT - 1)
        const center: Vec3 = [0, 1, 2].map((i) => head[i] + right[i] * a + up[i] * b + aim[i] * front) as Vec3
        writeBox(lamps, center, right, up, aim, LAMP_SIZE, LAMP_SIZE, LAMP_DEPTH)
        glows.push(...center.map((v, i) => v + aim[i] * LAMP_DEPTH))
      }
    }
  }
  return { towers, steel: new Float32Array(steel), lamps: new Float32Array(lamps), glows: new Float32Array(glows) }
}
