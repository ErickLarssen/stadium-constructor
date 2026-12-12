// The tall structure over a catalogue roof (phase 30, step 4; engines "cables" and "arches").
//
//   wheel   like a bicycle wheel: a thick ring at the back, posts with a ring at the front edge and
//           cables between them; with `hub`, a needle over the middle of the field held by cables
//   fan     four leaning masts outside the corners, with a fan of cables to the front edge
//   arch    one arch over the middle of the field, or one over the edge of each long side, standing on
//           two pillars outside the stadium, with cables down to the roof
//
// Everything stays over the roof (never over the pitch under the height of the roof edge), so the
// view, the lamps and the screens do not change. World coordinates. Pure functions.

import type { PlanPoint, Vec3 } from '../meshBuilder'
import { densePath, roofWarp } from '../roofShape'
import { ALL_PLACEMENTS } from '../roofGeometry'
import { resolvePlanLayout, sectionPlan } from '../sectionPlan'
import { applyTransform, sectionTransform } from '../standGeometry'
import { resolveTiers, tierBackEdge, tierVersions } from '../tierLayout'
import type { LayerPieces } from './pieces'
import { BarWriter, type RoofSheet, roofSheets, type RoofSpec } from './roofSheets'
import { designTop } from './roofSurface'
import { roofLook } from './roofs'
import type { RoofCrown } from './roofTypes'
import type { LayerColors } from './types'

/** Thickness of a cable: thicker than a real one, to be seen from far (a look). */
const CABLE = 0.24
/** How far outside the stadium the pillars and the masts stand. */
const OUTSIDE = 4
/** Straight pieces of an arch. */
const ARCH_PIECES = 40
/** Tones of the layer: the steel and the cables. */
const [STEEL, WIRE] = [0, 1]

export interface CrownParts {
  layer: LayerColors
  pieces: LayerPieces
  /** Highest point, and how far from the middle of the field it reaches. */
  top: number
  halfX: number
  halfZ: number
  /** arch only: from one pillar to the other. */
  span?: number
}

/** The outside of the stadium seen from above (world x, z), eaves included. */
export function stadiumOutline(spec: RoofSpec, sheets: readonly RoofSheet[]): PlanPoint[] {
  const layout = resolvePlanLayout(spec)
  const eaves = Math.max(0, ...(roofWarp(spec)?.points.outer ?? []))
  const far = Math.max(0, ...resolveTiers(spec.tiers).flatMap((tier) => tierVersions(tier).map((own) => tierBackEdge(own))), ...sheets.map((sheet) => sheet.line.back + eaves))
  return ALL_PLACEMENTS.flatMap((placement) => {
    const transform = sectionTransform(placement, spec.field)
    return densePath(sectionPlan(placement, layout, spec.field).path, far)(far).map(([x, z]): PlanPoint => {
      const p = applyTransform(transform, [x, 0, z])
      return [p[0], p[2]]
    })
  })
}

/** How far the outline goes along x near a line z = constant. */
function reachAt(outline: readonly PlanPoint[], z: number): number {
  const near = outline.filter((p) => Math.abs(p[1] - z) < 6).map((p) => Math.abs(p[0]))
  // Where the corners are open, near the line there may be only the long side: then the whole stadium.
  const all = Math.max(...outline.map((p) => Math.abs(p[0])))
  const found = Math.max(0, ...near)
  return found > all * 0.6 ? found : all
}

const steps = (count: number) => Array.from({ length: count + 1 }, (_, k) => k / count)

function wheel(out: BarWriter, crown: Extract<RoofCrown, { kind: 'wheel' }>, sheets: readonly RoofSheet[]) {
  const tops: Vec3[] = []
  const edges: Vec3[] = []
  for (const sheet of sheets) {
    // An even number, so a square corner has a post at its tip.
    const fractions = steps(2 * Math.max(1, Math.round(sheet.backLength / crown.spacing / 2)))
    const rim = fractions.map((f) => sheet.at(f, 0, crown.ring / 2))
    const edge = fractions.map((f) => sheet.at(f, 1, 0))
    const top = fractions.map((f) => sheet.at(f, 1, crown.height))
    out.line(rim, crown.ring, crown.ring, STEEL)
    out.line(top, crown.ring * 0.4, crown.ring * 0.4, STEEL)
    out.line(edge, crown.ring * 0.5, crown.ring * 0.5, STEEL)
    fractions.forEach((_, k) => {
      out.bar(edge[k], top[k], 0.35, 0.35, STEEL)
      out.bar([rim[k][0], rim[k][1] + crown.ring / 2, rim[k][2]], top[k], CABLE, CABLE, WIRE)
    })
    tops.push(...top.slice(1))
    edges.push(...edge.slice(1))
  }
  if (!crown.hub) return
  // The needle: its foot stays over the roof edge, so the air over the pitch is free.
  const foot = Math.max(...edges.map((p) => p[1])) + 2
  const head = Math.max(...tops.map((p) => p[1])) + crown.hub
  out.bar([0, foot, 0], [0, head, 0], 1.4, 1.4, STEEL)
  out.bar([0, foot - 1, 0], [0, foot, 0], 0.7, 0.7, STEEL)
  out.bar([0, head, 0], [0, head + crown.hub * 0.4, 0], 0.5, 0.5, STEEL)
  for (let k = 0; k < tops.length; k += 2) {
    out.bar(tops[k], [0, head - 1, 0], CABLE, CABLE, WIRE)
    out.bar(edges[k], [0, foot + 0.5, 0], CABLE, CABLE, WIRE)
  }
}

function fan(out: BarWriter, crown: Extract<RoofCrown, { kind: 'fan' }>, sheets: readonly RoofSheet[], outline: readonly PlanPoint[], roofTop: number) {
  const masts = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
    // Outside the point of the stadium farthest toward that corner.
    const [x, z] = outline.reduce((best, p) => (sx * p[0] + sz * p[1] > sx * best[0] + sz * best[1] ? p : best))
    const size = Math.hypot(x, z)
    const [ux, uz] = [x / size, z / size]
    const out2 = (far: number, aside: number, y: number): Vec3 => [x + ux * far - uz * aside, y, z + uz * far + ux * aside]
    return { ux, uz, foot: out2(OUTSIDE, 0, 0), head: out2(OUTSIDE + crown.lean, 0, roofTop + crown.height), stays: [-9, 9].map((aside) => out2(OUTSIDE + crown.lean + 20, aside, 0)) }
  })
  for (const { foot, head, stays } of masts) {
    out.bar(foot, head, crown.mast, crown.mast, STEEL)
    for (const stay of stays) out.bar(head, stay, CABLE * 1.5, CABLE * 1.5, WIRE)
  }
  for (const sheet of sheets) {
    const count = Math.max(1, Math.round(sheet.frontLength / crown.spacing))
    for (let k = 0; k < count; k++) {
      const p = sheet.at((k + 0.5) / count, 1, 0.2)
      const mast = masts.reduce((best, m) => (p[0] * m.ux + p[2] * m.uz > p[0] * best.ux + p[2] * best.uz ? m : best))
      out.bar(mast.head, p, CABLE, CABLE, WIRE)
    }
  }
}

function arch(out: BarWriter, crown: Extract<RoofCrown, { kind: 'arch' }>, sheets: readonly RoofSheet[], outline: readonly PlanPoint[], roofTop: number): number {
  // The long sides of the field are the east and the west.
  const long = sheets.filter((s) => s.placement.kind === 'side' && (s.placement.side === 'east' || s.placement.side === 'west'))
  if (long.length === 0) return 0
  const groups = crown.count === 1 ? [{ z: 0, held: long }] : long.map((sheet) => ({ z: sheet.at(0.5, 1, 0)[2], held: [sheet] }))
  let widest = 0
  for (const { z, held } of groups) {
    const half = reachAt(outline, z) + OUTSIDE
    widest = Math.max(widest, half * 2)
    const height = (x: number) => roofTop + crown.height * (1 - (x / half) ** 2)
    out.line(steps(ARCH_PIECES).map((t): Vec3 => [half * (2 * t - 1), height(half * (2 * t - 1)), z]), crown.width, crown.width, STEEL)
    for (const x of [-half, half]) out.bar([x, 0, z], [x, roofTop + crown.width / 2, z], crown.width * 1.3, crown.width * 1.3, STEEL)
    for (const sheet of held) {
      const count = Math.max(1, Math.round(sheet.frontLength / crown.spacing))
      for (let k = 0; k < count; k++) {
        for (const v of [1, 0.5]) {
          const p = sheet.at((k + 0.5) / count, v, 0.2)
          if (Math.abs(p[0]) < half * 0.95) out.bar([p[0], height(p[0]), z], p, CABLE, CABLE, WIRE)
        }
      }
    }
  }
  return widest
}

/** The tall structure of the roof of a stadium, or null when its design has none (or it has no roof). */
export function buildRoofCrown(spec: RoofSpec): CrownParts | null {
  const design = roofLook(spec.roof)
  if (typeof design === 'string' || !design.crown) return null
  const { crown } = design
  const sheets = roofSheets(spec)
  if (sheets.length === 0) return null
  const outline = stadiumOutline(spec, sheets)
  // Over the highest point of the roof, wherever its points took it.
  const tall = designTop(design)
  const roofTop = 1 + Math.max(...sheets.flatMap((sheet) => steps(12).flatMap((f) => [0, 0.5, 1].map((v) => sheet.at(f, v, tall)[1]))))
  const out = new BarWriter()
  let span: number | undefined
  if (crown.kind === 'wheel') wheel(out, crown, sheets)
  else if (crown.kind === 'fan') fan(out, crown, sheets, outline, roofTop)
  else span = arch(out, crown, sheets, outline, roofTop)
  const pieces = out.build('rod')
  let [top, halfX, halfZ] = [0, 0, 0]
  const m = pieces.matrices
  for (let i = 0; i < m.length; i += 16) {
    // The middle of a bar plus half of its length (and its thickness).
    const far = (axis: number) => Math.abs(m[i + 12 + axis]) + Math.abs(m[i + 4 + axis]) / 2 + Math.abs(m[i + axis]) + Math.abs(m[i + 8 + axis])
    top = Math.max(top, far(1))
    halfX = Math.max(halfX, far(0))
    halfZ = Math.max(halfZ, far(2))
  }
  return { layer: { colors: [crown.color, crown.cable], ...(crown.glow ? { glow: crown.glow } : {}) }, pieces, top, halfX, halfZ, ...(span ? { span } : {}) }
}

/** The widest distance across the roof (meters), for the wheel of cables: the diameter of its ring. */
export function roofDiameter(spec: RoofSpec): number {
  const points = roofSheets(spec).flatMap((sheet) => steps(12).map((f) => sheet.at(f, 0, 0)))
  let widest = 0
  points.forEach((a, i) => points.slice(i + 1).forEach((b) => (widest = Math.max(widest, Math.hypot(a[0] - b[0], a[2] - b[2])))))
  return widest
}
