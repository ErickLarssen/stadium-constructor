// The repeated pieces on a catalogue roof (phase 30): solar panels, blades, plants. Like the pieces of
// the facades, each one is a matrix of a unit shape (shapes.ts) for an InstancedMesh, in world
// coordinates, plus its color. They lie on the surface and follow the points of the roof.
// Pure functions: no React, no three.js.

import { cross, polylineLength, type Vec3 } from '../meshBuilder'
import { BACK_WALL_THICKNESS, stadiumRoofSpans } from '../roofGeometry'
import { roofWarp } from '../roofShape'
import { resolvePlanLayout, sectionPlan } from '../sectionPlan'
import type { StadiumSpec } from '../spec'
import { applyTransform, sectionTransform } from '../standGeometry'
import { resolveTiers } from '../tierLayout'
import { hash } from './hash'
import type { LayerPieces } from './pieces'
import { placeOn, type RoofLine, surfaceTop } from './roofSurface'
import { roofLook } from './roofs'
import type { RoofPieces } from './roofTypes'
import { shapeTriangles } from './shapes'
import { MAX_PIECES, MAX_TRIANGLES } from './types'

const unit = (v: Vec3): Vec3 => {
  const size = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / size, v[1] / size, v[2] / size]
}
const between = (a: Vec3, b: Vec3): Vec3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
const mix = (a: Vec3, s: number, b: Vec3, t: number): Vec3 => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t]

/** Which color of the layer the piece i of row j gets. */
function pickTone({ colors, pick }: RoofPieces, i: number, j: number): number {
  if (pick === 'rows') return j % colors.length
  if (pick === 'checker') return (i + j) % colors.length
  if (pick === 'random') return Math.min(colors.length - 1, Math.floor(hash(i, j, 11) * colors.length))
  return i % colors.length
}

/** Every layer of pieces of the roof of a stadium (empty without a catalogue roof). */
export function buildRoofPieces(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): { layer: RoofPieces; pieces: LayerPieces }[] {
  const design = roofLook(spec.roof)
  if (typeof design === 'string' || !design.pieces) return []
  const layers = design.pieces
  const layout = resolvePlanLayout(spec)
  const warp = roofWarp(spec)
  const roofs = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout).map(({ placement, span }) => {
    const transform = sectionTransform(placement, spec.field)
    const over = warp?.over(span)
    const line: RoofLine = { dFront: span.dFront, back: span.dBack + BACK_WALL_THICKNESS, heightFront: span.heightFront, heightBack: span.heightBack }
    const { path } = sectionPlan(placement, layout, spec.field)
    return { line, path, world: (p: Vec3) => (over ? over.move(applyTransform(transform, p)) : applyTransform(transform, p)) }
  })

  return layers.map((layer) => {
    const rowsAt = (scale: number) =>
      roofs.map(({ line, path }) => {
        const depth = line.back - line.dFront
        const rows = Math.max(1, Math.floor(depth / ((layer.every ?? layer.length) * scale)))
        return Array.from({ length: rows }, (_, j) => {
          const v = (j + 0.5) / rows
          const long = polylineLength(path(line.back - depth * v))
          return { v, long, count: Math.max(1, Math.round(long / (layer.width * scale))) }
        })
      })
    // Too many pieces for the stadium: all of them grow (the same rule as the facades).
    const most = Math.min(MAX_PIECES, MAX_TRIANGLES / shapeTriangles(layer.shape)) / layers.length
    const total = rowsAt(1).flat().reduce((sum, row) => sum + row.count, 0) * (layer.density ?? 1)
    const scale = Math.max(1, Math.sqrt(total / most) * 1.02)

    const matrices: number[] = []
    const tones: number[] = []
    const shades: number[] = []
    const [fillAlong, fillAcross] = layer.fill ?? [0.96, 0.96]
    const tilt = ((layer.tilt ?? 0) * Math.PI) / 180
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)]
    rowsAt(scale).forEach((rows, r) => {
      const { line, path, world } = roofs[r]
      const depth = line.back - line.dFront
      rows.forEach(({ v, long, count }, j) => {
        const up = surfaceTop(design.surface, v, depth)
        for (let i = 0; i < count; i++) {
          const own = i + r * 1000
          if (layer.density !== undefined && hash(own, j, 31) > layer.density) continue
          const f = (i + 0.5) / count
          const at = (df: number, dv: number) => world(placeOn(path, line, f + df, v + dv, up))
          const p = at(0, 0)
          const along = unit(between(at(-0.4 / count, 0), at(0.4 / count, 0)))
          const normal = unit(cross(along, between(at(0, -0.01), at(0, 0.01))))
          const toField = cross(normal, along)
          // Tilted around the edge direction: the side toward the field goes up.
          const y = mix(toField, c, normal, s)
          const z = mix(normal, c, toField, -s)
          const part = 1 - (layer.jitter ?? 0) * hash(own, j, 17)
          const size: Vec3 = [(long / count) * fillAlong * part, layer.length * scale * fillAcross * part, layer.height * part]
          // A tilted piece is lifted, so its low side stays on the roof.
          const place = mix(p, 1, normal, (Math.abs(s) * size[1]) / 2)
          matrices.push(along[0] * size[0], along[1] * size[0], along[2] * size[0], 0, y[0] * size[1], y[1] * size[1], y[2] * size[1], 0)
          matrices.push(z[0] * size[2], z[1] * size[2], z[2] * size[2], 0, place[0], place[1], place[2], 1)
          tones.push(pickTone(layer, i, j))
          shades.push(1 + (hash(own, j, 23) - 0.5) * 2 * (layer.variation ?? 0))
        }
      })
    })
    return { layer, pieces: { shape: layer.shape, matrices: new Float32Array(matrices), tones: new Float32Array(tones), shades: new Float32Array(shades) } }
  })
}
