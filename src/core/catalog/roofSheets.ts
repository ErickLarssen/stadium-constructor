// The roof of a whole stadium as a set of sheets, one per side or corner, for what is drawn over it
// (phase 30, step 4): any place (f along the sheet, v from the back wall to the front edge) becomes a
// world point that follows the points of the roof. Also the writer of bars: each bar between two world
// points is one copy of a unit shape, for an InstancedMesh. Pure functions: no React, no three.js.

import { cross, pointAtFraction, polylineLength, type PlanPath, type Vec3 } from '../meshBuilder'
import { BACK_WALL_THICKNESS, stadiumRoofSpans } from '../roofGeometry'
import { roofWarp } from '../roofShape'
import { resolvePlanLayout, sectionPlan } from '../sectionPlan'
import type { SectionPlacement, StadiumSpec } from '../spec'
import { applyTransform, sectionTransform } from '../standGeometry'
import { resolveTiers } from '../tierLayout'
import type { LayerPieces } from './pieces'
import { placeOn, type RoofLine } from './roofSurface'
import type { PieceShape } from './types'

export type RoofSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>

export interface RoofSheet {
  placement: SectionPlacement
  line: RoofLine
  path: PlanPath
  /** Length along the back wall and along the front edge. */
  backLength: number
  frontLength: number
  /** A place of the sheet, `up` meters over its underside, in the world. */
  at: (f: number, v: number, up: number) => Vec3
  /** A point of the local frame of the sheet, in the world. */
  world: (p: Vec3) => Vec3
}

export function roofSheets(spec: RoofSpec): RoofSheet[] {
  const layout = resolvePlanLayout(spec)
  const warp = roofWarp(spec)
  return stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout).map(({ placement, span }) => {
    const transform = sectionTransform(placement, spec.field)
    const over = warp?.over(span)
    const line: RoofLine = { dFront: span.dFront, back: span.dBack + BACK_WALL_THICKNESS, heightFront: span.heightFront, heightBack: span.heightBack }
    const { path } = sectionPlan(placement, layout, spec.field)
    const world = (p: Vec3) => (over ? over.move(applyTransform(transform, p)) : applyTransform(transform, p))
    return {
      placement,
      line,
      path,
      backLength: polylineLength(path(line.back)),
      frontLength: polylineLength(path(line.dFront)),
      at: (f, v, up) => world(placeOn(path, line, f, v, up)),
      world,
    }
  })
}

/** The sheets in order around the stadium, the way their paths run: the end of one meets the start of the next. */
export function inRingOrder(sheets: readonly RoofSheet[]): RoofSheet[] {
  const angle = (sheet: RoofSheet) => {
    const [x, z] = pointAtFraction(sheet.path(sheet.line.back), 0.5).point
    const p = sheet.world([x, 0, z])
    return Math.atan2(p[2], p[0])
  }
  // A path has the outside on its left, so seen from above the angle goes down along it.
  return sheets.map((sheet) => ({ sheet, angle: angle(sheet) })).sort((a, b) => b.angle - a.angle).map(({ sheet }) => sheet)
}

/** Collects bars: copies of a closed unit shape stretched between two points. */
export class BarWriter {
  private matrices: number[] = []
  private tones: number[] = []
  private shades: number[] = []

  /** A bar from a to b: `width` across and `height` up (both around the line), in the color `tone` of its layer. */
  bar(a: Vec3, b: Vec3, width: number, height = width, tone = 0, shade = 1) {
    const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const length = Math.hypot(d[0], d[1], d[2])
    if (length < 0.02) return
    const y: Vec3 = [d[0] / length, d[1] / length, d[2] / length]
    const flat = Math.hypot(y[0], y[2])
    // Across the bar and level; a bar standing straight up has no such direction: any will do.
    const x: Vec3 = flat > 1e-6 ? [-y[2] / flat, 0, y[0] / flat] : [1, 0, 0]
    const z = cross(x, y)
    const at = (axis: number) => (a[axis] + b[axis]) / 2 - (z[axis] * height) / 2
    this.matrices.push(x[0] * width, x[1] * width, x[2] * width, 0, d[0], d[1], d[2], 0, z[0] * height, z[1] * height, z[2] * height, 0, at(0), at(1), at(2), 1)
    this.tones.push(tone)
    this.shades.push(shade)
  }

  /** A line of bars through several points. */
  line(points: readonly Vec3[], width: number, height = width, tone = 0, shade = 1) {
    for (let i = 1; i < points.length; i++) this.bar(points[i - 1], points[i], width, height, tone, shade)
  }

  build(shape: PieceShape): LayerPieces {
    return { shape, matrices: new Float32Array(this.matrices), tones: new Float32Array(this.tones), shades: new Float32Array(this.shades) }
  }
}
