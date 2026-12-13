// Decorative themes (phase 17, step 3): original designs on the outside of the stadium, built on
// the skin of core/facadeSkin.ts. Pure functions: no React, no three.js.
//
//   geometric: a pierced screen (8-point stars in a grid)    ✦ ✦ ✦ ✦
//   tent:      a crown of fabric peaks along the top edge    /\/\/\/\
//   dune:      a band at the top with a wavy edge, in layers  ~~~~~~~
//
// The geometric screen is a skin with a cut-out texture: geometricMaskAt says where it is solid,
// and the scene draws the texture from it (so the pattern can be tested without a browser).

import { facadeDepth, STYLE_DEPTH } from './catalog/facadeDepth'
import { facadeSkin, type SkinMesh, skinLength, skinMesh, skinPoint } from './facadeSkin'
import { type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { StadiumSpec } from './spec'

export type DecorationTheme = NonNullable<StadiumSpec['decoration']>['theme']

/** The decorations sit this far outside the wall: outside the deepest facade style pieces. */
export const DECORATION_OFFSET = 0.9

/** With a deep facade of the catalogue (phase 29), they go farther out. */
export const decorationOffset = (facade: StadiumSpec['facade']): number => DECORATION_OFFSET + Math.max(0, facadeDepth(facade) - STYLE_DEPTH)

/** Geometric screen: one star per square tile this wide (meters); thickness of the lines. */
export const GEOMETRIC_TILE = 2
const STAR_SIZE = 0.62
const LINE = 0.07
const FRAME = 0.95

/** Tent crown: width of one peak, and the heights of the high and low peaks; lean outward. */
export const TENT_SPACING = 8
export const TENT_HIGH = 6
export const TENT_LOW = 3.5
const TENT_LEAN = 1.2

/** Dunes: depth of the band below the top, height of the waves above it, waves around the stadium, layers. */
export const DUNE_BAND = 5
export const DUNE_AMPLITUDE = 3
export const DUNE_WAVES = 14
export const DUNE_LAYERS = 4
const DUNE_STEP = 1
/** Sand tones, from the bottom layer to the top (linear RGB 0..1, darker below). */
export const DUNE_COLORS: Vec3[] = [
  [0.55, 0.38, 0.2],
  [0.7, 0.5, 0.28],
  [0.82, 0.64, 0.38],
  [0.93, 0.8, 0.56],
]

type DecorSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'decoration'> & Partial<Pick<StadiumSpec, 'facade' | 'site'>>

/**
 * Whether the geometric screen is solid at (u, v) meters (u along the outline, v up). Each tile
 * holds an 8-point star (an upright square and a square turned 45°): the outline of the star and
 * the frame of the tile are solid, the rest is open.
 */
export function geometricMaskAt(u: number, v: number): boolean {
  const wrap = (a: number) => ((((a / GEOMETRIC_TILE) % 1) + 1) % 1) * 2 - 1
  const x = wrap(u)
  const y = wrap(v)
  const upright = Math.max(Math.abs(x), Math.abs(y))
  const turned = (Math.abs(x) + Math.abs(y)) / Math.SQRT2
  // Distance (roughly) to the outline of the star: the union of the two squares.
  const star = Math.min(upright, turned) - STAR_SIZE
  return Math.abs(star) < LINE || upright > FRAME || upright < LINE * 1.5
}

/** Height of the top of the dunes above the top of the stadium, at the world point (x, z). */
export function duneWaveAt(x: number, z: number): number {
  const angle = Math.atan2(z, x)
  return DUNE_AMPLITUDE * (0.5 + 0.5 * Math.sin(angle * DUNE_WAVES))
}

export interface TentCrown {
  /** Peaks in white and in the club color, alternating. */
  light: MeshData
  colored: MeshData
}

/** The crown of fabric peaks along the top of the stadium. */
export function buildTentCrown(spec: DecorSpec): TentCrown {
  const light = new TriangleBuilder()
  const colored = new TriangleBuilder()
  if (spec.decoration?.theme === 'tent') {
    for (const section of facadeSkin(spec, decorationOffset(spec.facade))) {
      const length = skinLength(section)
      const count = Math.max(1, Math.round(length / TENT_SPACING))
      for (let k = 0; k < count; k++) {
        const a = skinPoint(section, (k * length) / count, section.top)
        const b = skinPoint(section, ((k + 1) * length) / count, section.top)
        const middle = skinPoint(section, ((k + 0.5) * length) / count, section.top)
        const rise = k % 2 === 0 ? TENT_HIGH : TENT_LOW
        const n = middle.normal
        const peak: Vec3 = [middle.position[0] + n[0] * TENT_LEAN, section.top + rise, middle.position[2] + n[2] * TENT_LEAN]
        // Facing out and a little up (the peak leans outward).
        const length2 = Math.hypot(rise, TENT_LEAN)
        const normal: Vec3 = [(n[0] * rise) / length2, -TENT_LEAN / length2, (n[2] * rise) / length2]
        ;(k % 2 === 0 ? colored : light).triangle(a.position, b.position, peak, normal)
      }
    }
  }
  return { light: light.build(), colored: colored.build() }
}

export interface DuneBand extends MeshData {
  /** RGB per vertex (sand layers). */
  colors: Float32Array
}

/** The band of dunes at the top of the stadium: wavy top edge, layers of sand that follow it. */
export function buildDuneBand(spec: DecorSpec): DuneBand {
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  if (spec.decoration?.theme === 'dune') {
    for (const section of facadeSkin(spec, decorationOffset(spec.facade))) {
      const length = skinLength(section)
      const bottom = Math.max(section.bottom, section.top - DUNE_BAND)
      const steps = Math.max(1, Math.ceil(length / DUNE_STEP))
      const columns = Array.from({ length: steps + 1 }, (_, i) => {
        const point = skinPoint(section, (i * length) / steps, section.top)
        const top = section.top + duneWaveAt(point.position[0], point.position[2])
        return { point, top }
      })
      for (let i = 0; i < steps; i++) {
        const c0 = columns[i]
        const c1 = columns[i + 1]
        const normal = skinPoint(section, ((i + 0.5) * length) / steps, 0).normal
        for (let layer = 0; layer < DUNE_LAYERS; layer++) {
          // Layer boundaries: proportional between the bottom and the wavy top (they follow the wave).
          const y = (c: typeof c0, k: number) => bottom + ((c.top - bottom) * k) / DUNE_LAYERS
          const p = (c: typeof c0, k: number): Vec3 => [c.point.position[0], y(c, k), c.point.position[2]]
          const quad = [p(c0, layer), p(c1, layer), p(c1, layer + 1), p(c0, layer), p(c1, layer + 1), p(c0, layer + 1)]
          // Wind the triangles so they face the outward normal.
          const e1 = [quad[1][0] - quad[0][0], quad[1][1] - quad[0][1], quad[1][2] - quad[0][2]]
          const e2 = [quad[2][0] - quad[0][0], quad[2][1] - quad[0][1], quad[2][2] - quad[0][2]]
          const face = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
          const flip = face[0] * normal[0] + face[2] * normal[2] < 0
          const order = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]
          for (const k of order) {
            positions.push(...quad[k])
            normals.push(...normal)
            colors.push(...DUNE_COLORS[layer])
          }
        }
      }
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors) }
}

/** The geometric screen: the skin at DECORATION_OFFSET (texture coordinates in meters; the cut-out comes from geometricMaskAt). */
export function buildGeometricScreen(spec: DecorSpec): SkinMesh {
  return skinMesh(spec.decoration?.theme === 'geometric' ? facadeSkin(spec, decorationOffset(spec.facade)) : [])
}
