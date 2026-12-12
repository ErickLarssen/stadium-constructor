// Floodlights (phase 16, steps 2 and 3): four masts on the structure of the stadium, each with a
// head full of lamps aimed at the field; or fixtures along the front edge of the roof; or a light
// ring (a glowing strip) under that edge; or light bars over the sides (oval without a roof).
// One style at a time. Pure functions: no React, no three.js.
//
//   seen from the side (one corner)
//                    ┌──┐ <- head, lamps on the face that looks at the field
//                    └┬─┘
//                     │  <- mast, MAST_RISE tall
//        ____________ ▣ <- foot: on top of the stand, MAST_INSET in from its back edge
//       /  stand        (or on the roof, where the roof covers that point)
//
// Until 2026-12-07 these were tall towers standing on the ground outside the stadium; the owner
// asked for lights that come from the structure of the stadium, as in stadiums of today. Each
// quarter of the stadium gets one mast, at the point of its stands farthest along the diagonal:
// on the corner stand where there is one, else at the end of a side stand.

import { exitAnchors } from './exitAnchors'
import { placementBoxWall } from './boxWall'
import { cross, type MeshData, type PlanPoint, pointAtFraction, TriangleBuilder, type Vec3 } from './meshBuilder'
import { roofLook } from './catalog/roofs'
import { roofTopAt, roofTopHeight, roofUnderside, stadiumRoofSpans } from './roofGeometry'
import { densePath, roofWarp, warpRise } from './roofShape'
import { profileAt, samePlacement } from './screens'
import { stadiumTop, structureTowers } from './structureTowers'
import { isCornerAvailable, isSectionBuilt, resolvePlanLayout, sectionPlan, sectionsLayout } from './sectionPlan'
import { applyTransform, sectionTransform } from './standGeometry'
import type { StadiumSpec } from './spec'
import { resolveTiers, tierBackEdge, tierTopHeight, tierAt } from './tierLayout'

/** The foot of a mast: this far in from the back edge of the stand (and from the end of a side stand). */
export const MAST_INSET = 1.5
/** How tall a mast is, from its foot to the bottom of its head. */
export const MAST_RISE = 15
/** Size of the head (the panel of lamps) and of the mast. */
export const HEAD_WIDTH = 10
export const HEAD_HEIGHT = 5
const HEAD_DEPTH = 0.8
const MAST = 1.4
/** On a structural tower, the head stands this far above its top (on a short post). */
export const HEAD_ON_TOWER = 1.5
/** Lamps on the face of each head: rows × columns. */
export const LAMP_ROWS = 4
export const LAMP_COLUMNS = 8
const LAMP_SIZE = 1.25
const LAMP_DEPTH = 0.15

export { stadiumTop }

type LightingSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'lighting'> & Partial<Pick<StadiumSpec, 'towers' | 'facade'>>

/** Where a cone of light comes from (a tower head, or the middle of a side of the roof). */
export interface LightSource {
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
  /** One cone of light each. */
  sources: LightSource[]
  /** One cone from high above the center covering the same (lower graphics quality), or null. */
  overhead: LightSource | null
  /** Masts and head frames (and the roof fixtures): unit-box matrices (world). */
  steel: Float32Array
  /** Lamps: unit-box matrices (world). */
  lamps: Float32Array
  /** Center of the front of every lamp (world, x y z after each other): where the glow goes. */
  glows: Float32Array
  /** The light ring under the edge of the roof (empty for the other styles). */
  strip: MeshData
}

/** The foot of a mast: world position, on top of the stand (or of the roof over it). */
export interface MastFoot {
  x: number
  y: number
  z: number
}

/**
 * Where the four masts stand, in the order ne, se, sw, nw (a quarter without stands has none).
 * In each quarter, the back of every built section (MAST_INSET in) is searched for the point
 * farthest along the diagonal, on a corner stand if the quarter has one. At the end of a side
 * stand the foot moves MAST_INSET in along it too. The foot stands on the top of that tier, or
 * on the roof where the roof covers the section.
 */
export function mastFeet(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): MastFoot[] {
  const layout = resolvePlanLayout(spec)
  const { field } = spec
  const tiers = resolveTiers(spec.tiers)
  const spans = stadiumRoofSpans(tiers, spec.roof, layout)
  const warp = roofWarp(spec)
  const size = Math.hypot(field.length, field.width)
  const feet: MastFoot[] = []
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    const diag = [(sx * field.length) / size, (sz * field.width) / size]
    let best: { foot: MastFoot; dot: number; corner: boolean } | undefined
    for (const resolvedTier of tiers) {
      for (const section of resolvedTier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const tier = tierAt(resolvedTier, section.placement)
        // A "paredão de camarotes" (phase 26): the mast stands on its roof.
        const wall = section.boxWall ? placementBoxWall(tiers, section.placement, layout) : undefined
        const back = Math.max(tierBackEdge(tier), wall?.to ?? 0) - MAST_INSET
        if (back <= tier.setback) continue
        const corner = section.placement.kind === 'corner'
        const transform = sectionTransform(section.placement, field)
        const path = sectionPlan(section.placement, layout, field).path(back)
        const length = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0)
        if (length <= 2 * MAST_INSET) continue
        // The ends of a side stand: MAST_INSET in along it.
        const inset = corner ? 0 : MAST_INSET / length
        const span = spans.find((s) => samePlacement(s.placement, section.placement))
        const y = Math.max(tierTopHeight(tier), wall?.top ?? 0, span ? roofTopHeight(span.span, roofLook(spec.roof)) + (warp ? warpRise(warp, span.span) : 0) : 0)
        for (let k = 0; k <= 32; k++) {
          const [px, pz] = pointAtFraction(path, inset + ((1 - 2 * inset) * k) / 32).point
          const [x, , z] = applyTransform(transform, [px, 0, pz])
          if (x * sx <= 1e-6 || z * sz <= 1e-6) continue
          const dot = x * diag[0] + z * diag[1]
          const better =
            !best || (corner && !best.corner) || (corner === best.corner && (dot > best.dot + 1e-6 || (Math.abs(dot - best.dot) <= 1e-6 && y > best.foot.y)))
          if (better) best = { foot: { x, y, z }, dot, corner }
        }
      }
    }
    if (best) feet.push(best.foot)
  }
  return feet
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

/** Lamps on a head: rows × columns of lamps on its front face (and a glow in front of each). */
function writeHead(steel: number[], lamps: number[], glows: number[], head: Vec3, aim: Vec3, size: { width: number; height: number; depth: number; rows: number; columns: number; lamp: number }) {
  const right = normalize(cross([0, 1, 0], aim))
  const up = cross(aim, right)
  writeBox(steel, head, right, up, aim, size.width, size.height, size.depth)
  const front = size.depth / 2 + LAMP_DEPTH / 2
  const gap = Math.min(size.width / size.columns, size.height / size.rows) - size.lamp
  for (let row = 0; row < size.rows; row++) {
    for (let column = 0; column < size.columns; column++) {
      const a = ((column + 0.5) / size.columns - 0.5) * (size.width - gap)
      const b = ((row + 0.5) / size.rows - 0.5) * (size.height - gap)
      const center: Vec3 = [0, 1, 2].map((i) => head[i] + right[i] * a + up[i] * b + aim[i] * front) as Vec3
      writeBox(lamps, center, right, up, aim, size.lamp, size.lamp, LAMP_DEPTH)
      glows.push(...center.map((v, i) => v + aim[i] * LAMP_DEPTH))
    }
  }
}

/** Half-angle of a cone from `from` along `aim` that reaches every target (plus SPREAD_MARGIN). */
function coneSpread(from: Vec3, aim: Vec3, targets: readonly Vec3[], max = Math.PI / 2.2): number {
  const angles = targets.map((p) => {
    const v = normalize([p[0] - from[0], p[1] - from[1], p[2] - from[2]])
    return Math.acos(Math.max(-1, Math.min(1, v[0] * aim[0] + v[1] * aim[1] + v[2] * aim[2])))
  })
  return Math.min(max, Math.max(...angles) + SPREAD_MARGIN)
}

/** Roof-edge fixtures: one every ROOF_LAMP_SPACING along the front edge of the roof, on top of it. */
export const ROOF_LAMP_SPACING = 5
/** The light ring: a glowing strip under the front edge of the roof, this wide. */
export const LIGHT_RING_WIDTH = 0.85
/** ...and a lip this tall on the front face of the edge (seen from above). */
export const LIGHT_RING_LIP = 0.4
/** Largest cone of a light on the roof (it is close to the stands under it). */
export const ROOF_MAX_SPREAD = (75 * Math.PI) / 180
/** The single cone of the lower graphics qualities comes from this high above the stadium. */
export const OVERHEAD_HEIGHT = 120

/** Whether a roof style can be built: there must be a roof somewhere. */
export function floodlightBlocker(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): 'roof' | null {
  return stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec)).length > 0 ? null : 'roof'
}

/**
 * Whether floodlight towers can be built (decision of the owner, 2026-12-06): a stadium with a roof
 * already has its lights inside, so towers outside only make sense when the four corners are open
 * (rectangular shape, or both ends "open"; with or without a roof) or on an oval with no roof at
 * all. 'shape' = closed corners and not an oval; 'roof' = an oval with a roof somewhere.
 */
export function floodlightTowersBlocker(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): 'shape' | 'roof' | null {
  if (cornersOpen(spec.layout)) return null
  if (spec.layout.shape !== 'oval') return 'shape'
  return floodlightBlocker(spec) === null ? 'roof' : null
}

/** Whether none of the four corners can have a stand (rectangular shape or both ends "open"). */
export function cornersOpen(layout: StadiumSpec['layout']): boolean {
  const plan = sectionsLayout(layout)
  return (['ne', 'se', 'sw', 'nw'] as const).every((corner) => !isCornerAvailable({ kind: 'corner', corner }, plan))
}

/**
 * Light bars (2026-12-06): on an oval with no roof, one long bar of lamps over the west stand and
 * one over the east stand, standing on pillars on top of the outermost tier of that side.
 *
 *   seen from the side (across the stand)          seen from the field
 *        ┌─┐ <- bar, lamps tilted to the field      ┌────────────────────────────┐ <- BAR_SHARE of the side
 *        └┬┘                                         └──┬──────┬──────┬──────┬──┘
 *         │ <- pillar, BAR_LIFT                         │      │      │      │   <- pillars
 *   ╱╱╱╱╱╱╱ <- top of the stand                   ══════════════════════════════════ top of the stand
 *
 * The bar follows the curve of the stand in straight pieces (about BAR_PIECE long each), set
 * BAR_INSET in from the back edge of the tier.
 */
export const BAR_SHARE = 0.9
export const BAR_LIFT = 12
export const BAR_HEIGHT = 3
export const BAR_INSET = 1.5
export const BAR_PIECE = 10
/** Lamps on each piece: rows, and one column every BAR_LAMP_STEP meters. */
export const BAR_LAMP_ROWS = 2
export const BAR_LAMP_STEP = 1.4
const BAR_DEPTH = 0.8
const BAR_LAMP = 1
const PILLAR = 1
/** Cones of light per bar (at a quarter and three quarters of it). */
export const BAR_SOURCES = [0.25, 0.75]

/** Whether light bars can be built: an oval ('shape' otherwise) with no roof at all ('roof'). */
export function lightBarsBlocker(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): 'shape' | 'roof' | null {
  if (spec.layout.shape !== 'oval') return 'shape'
  return floodlightBlocker(spec) === null ? 'roof' : null
}

/** One bar: where its pieces start and end (world, at the bottom of the bar), on the west or east side. */
export function lightBarPath(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>, side: 'west' | 'east'): Vec3[] | null {
  const layout = resolvePlanLayout(spec)
  const placement = { kind: 'side' as const, side }
  const tiers = resolveTiers(spec.tiers)
  const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement))).map((tier) => tierAt(tier, placement))
  if (built.length === 0) return null
  const outer = built.reduce((a, b) => (tierBackEdge(b) > tierBackEdge(a) ? b : a))
  // A "paredão de camarotes" (phase 26): the bar goes on its roof.
  const wall = placementBoxWall(tiers, placement, layout)
  const top = Math.max(...built.map(tierTopHeight), wall?.top ?? 0)
  const path = sectionPlan(placement, layout, spec.field).path(Math.max(tierBackEdge(outer), wall?.to ?? 0) - BAR_INSET)
  const pathLength = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0)
  const pieces = Math.max(1, Math.round((pathLength * BAR_SHARE) / BAR_PIECE))
  const transform = sectionTransform(placement, spec.field)
  const start = (1 - BAR_SHARE) / 2
  return Array.from({ length: pieces + 1 }, (_, k) => {
    const [x, z] = pointAtFraction(path, start + (BAR_SHARE * k) / pieces).point
    return applyTransform(transform, [x, top + BAR_LIFT, z])
  })
}

/** The floodlights of a stadium: towers, fixtures on the roof edge, or a light ring under it. */
export function buildFloodlights(spec: LightingSpec): Floodlights {
  const sources: LightSource[] = []
  const steel: number[] = []
  const lamps: number[] = []
  const glows: number[] = []
  const strip = new TriangleBuilder()
  // Towers where they are not allowed (an old stadium or link) are not drawn.
  const chosen = spec.lighting?.floodlights
  const kind =
    (chosen === 'towers' && floodlightTowersBlocker(spec) !== null) || (chosen === 'bars' && lightBarsBlocker(spec) !== null) ? undefined : chosen
  // What the light must reach: the corners of the field and the outer corners of the stands.
  const { length, width } = spec.field
  const targets: Vec3[] = kind
    ? [
        ...[1, -1].flatMap((sx) => [1, -1].map((sz): Vec3 => [(sx * length) / 2, 0, (sz * width) / 2])),
        ...exitAnchors(spec, 0).map((anchor): Vec3 => [anchor.x, 0, anchor.z]),
      ]
    : []
  const overheadY = kind ? stadiumTop(spec) + OVERHEAD_HEIGHT : 0
  const overheadHead: Vec3 = [0, overheadY, 0]
  const done = () => ({
    sources,
    overhead: sources.length > 0 ? { head: overheadHead, aim: [0, -1, 0] as Vec3, spread: coneSpread(overheadHead, [0, -1, 0], targets) } : null, steel: new Float32Array(steel), lamps: new Float32Array(lamps), glows: new Float32Array(glows), strip: strip.build() })
  if (!kind) return done()

  // With structural towers (phase 17), the heads sit on top of them: no masts of their own.
  const structural = kind === 'towers' ? structureTowers({ ...spec, towers: spec.towers }) : []
  if (structural.length > 0) {
    for (const tower of structural) {
      const head: Vec3 = [tower.x, tower.height + HEAD_ON_TOWER + HEAD_HEIGHT / 2, tower.z]
      const aim = normalize([-head[0], -head[1], -head[2]])
      sources.push({ head, aim, spread: coneSpread(head, aim, targets) })
      writeBox(steel, [tower.x, tower.height + HEAD_ON_TOWER / 2, tower.z], [1, 0, 0], [0, 1, 0], [0, 0, 1], MAST, HEAD_ON_TOWER, MAST)
      writeHead(steel, lamps, glows, head, aim, { width: HEAD_WIDTH, height: HEAD_HEIGHT, depth: HEAD_DEPTH, rows: LAMP_ROWS, columns: LAMP_COLUMNS, lamp: LAMP_SIZE })
    }
    return done()
  }
  if (kind === 'towers') {
    for (const { x, y, z } of mastFeet(spec)) {
      const head: Vec3 = [x, y + MAST_RISE + HEAD_HEIGHT / 2, z]
      // The lamps look at the center of the field.
      const aim = normalize([-x, -head[1], -z])
      // Up on the stand, the mast lights the field and the other stands, not the corner under it.
      const ahead = targets.filter((p) => !(Math.sign(p[0]) === Math.sign(x) && Math.sign(p[2]) === Math.sign(z) && Math.hypot(p[0], p[2]) > Math.hypot(x, z) - 1))
      sources.push({ head, aim, spread: coneSpread(head, aim, ahead) })
      // Mast from the top of the stand up to the bottom of the head, then the head with its lamps.
      writeBox(steel, [x, y + MAST_RISE / 2, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], MAST, MAST_RISE, MAST)
      writeHead(steel, lamps, glows, head, aim, { width: HEAD_WIDTH, height: HEAD_HEIGHT, depth: HEAD_DEPTH, rows: LAMP_ROWS, columns: LAMP_COLUMNS, lamp: LAMP_SIZE })
    }
    return done()
  }

  if (kind === 'bars') {
    const { length } = spec.field
    for (const side of ['west', 'east'] as const) {
      const points = lightBarPath(spec, side)
      if (!points) continue
      const top = points[0][1] - BAR_LIFT
      // Each lamp looks at a point on the middle line of the field, across from it.
      const aimAt = (head: Vec3) => normalize([Math.max(-length / 2, Math.min(length / 2, head[0])) * 0.6 - head[0], -head[1], -head[2]])
      for (let k = 0; k < points.length - 1; k++) {
        const a = points[k]
        const b = points[k + 1]
        const head: Vec3 = [(a[0] + b[0]) / 2, a[1] + BAR_HEIGHT / 2, (a[2] + b[2]) / 2]
        const width = Math.hypot(b[0] - a[0], b[2] - a[2])
        // The piece faces the field square on (its normal across the bar), tilted down toward the field.
        const along = normalize([b[0] - a[0], 0, b[2] - a[2]])
        let across: Vec3 = [along[2], 0, -along[0]]
        if (across[0] * head[0] + across[2] * head[2] > 0) across = [-across[0], 0, -across[2]]
        const toField = aimAt(head)
        const down = toField[1]
        const flat = Math.sqrt(Math.max(0, 1 - down * down))
        const aim = normalize([across[0] * flat, down, across[2] * flat])
        writeHead(steel, lamps, glows, head, aim, {
          width,
          height: BAR_HEIGHT,
          depth: BAR_DEPTH,
          rows: BAR_LAMP_ROWS,
          columns: Math.max(1, Math.round(width / BAR_LAMP_STEP)),
          lamp: BAR_LAMP,
        })
      }
      // Pillars from the top of the stand up to the bar.
      for (const p of points) writeBox(steel, [p[0], top + BAR_LIFT / 2, p[2]], [1, 0, 0], [0, 1, 0], [0, 0, 1], PILLAR, BAR_LIFT, PILLAR)
      // The cones of light.
      const total = points.length - 1
      for (const share of BAR_SOURCES) {
        const at = share * total
        const k = Math.min(total - 1, Math.floor(at))
        const t = at - k
        const p = points[k].map((v, i) => v + (points[k + 1][i] - v) * t) as Vec3
        const head: Vec3 = [p[0], p[1] + BAR_HEIGHT / 2, p[2]]
        const aim = aimAt(head)
        sources.push({ head, aim, spread: coneSpread(head, aim, targets) })
      }
    }
    return done()
  }

  // On the roof: every section with a roof. The cones of light come from the middle of each side.
  const layout = resolvePlanLayout(spec)
  const style = roofLook(spec.roof)
  const warp = roofWarp(spec)
  for (const { placement, span } of stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)) {
    const transform = sectionTransform(placement, spec.field)
    const plan = sectionPlan(placement, layout, spec.field)
    // With roof points (phase 30), everything here hangs from the moved roof.
    const over = warp?.over(span)
    const world = (p: PlanPoint, y: number): Vec3 => {
      const point = applyTransform(transform, [p[0], y, p[1]])
      return over ? over.move(point) : point
    }
    const ringPath = over ? densePath(plan.path, span.dFront) : plan.path
    const underside = roofUnderside(span, style) as [number, number][]
    const front = underside[0][1]
    if (placement.kind === 'side') {
      const middle = pointAtFraction(plan.path(span.dFront), 0.5).point
      const y = kind === 'ring' ? front - 0.5 : roofTopAt(span, style, span.dFront) + 1
      const head = world(middle, y)
      const aim = normalize([-head[0], -head[1], -head[2]])
      sources.push({ head, aim, spread: coneSpread(head, aim, targets, ROOF_MAX_SPREAD) })
    }
    if (kind === 'roof-edge') {
      const d = span.dFront + 0.6
      const path = plan.path(d)
      const pathLength = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0)
      const count = Math.max(1, Math.round(pathLength / ROOF_LAMP_SPACING))
      const y = roofTopAt(span, style, d) + 0.6
      for (let k = 0; k < count; k++) {
        const head = world(pointAtFraction(path, (k + 0.5) / count).point, y)
        const aim = normalize([-head[0], -head[1], -head[2]])
        writeHead(steel, lamps, glows, head, aim, { width: 1.6, height: 1, depth: 0.5, rows: 1, columns: 2, lamp: 0.65 })
      }
    } else {
      // The light ring: a strip under the front edge of the roof, facing down.
      const d0 = span.dFront + 0.05
      const d1 = d0 + LIGHT_RING_WIDTH
      const inner = ringPath(d0)
      const outer = ringPath(d1)
      if (inner.length !== outer.length) continue
      const yAt = (d: number) => profileAt(underside, d) - 0.03
      for (let i = 0; i < inner.length - 1; i++) {
        strip.quad(world(inner[i], yAt(d0)), world(inner[i + 1], yAt(d0)), world(outer[i + 1], yAt(d1)), world(outer[i], yAt(d1)), [0, -1, 0])
      }
      // And a thin lip on the front face of the edge, facing the field, so the ring shows from above too.
      const lip = ringPath(span.dFront - 0.02)
      const inward = applyTransform({ ...transform, position: [0, 0, 0] }, [0, 0, -1])
      for (let i = 0; i < lip.length - 1; i++) {
        strip.quad(world(lip[i], front), world(lip[i + 1], front), world(lip[i + 1], front + LIGHT_RING_LIP), world(lip[i], front + LIGHT_RING_LIP), inward)
      }
    }
  }
  return done()
}
