// Facade styles (phase 17, step 1): what the outside wall of the stadium is made of. Every style
// is the skin of core/facadeSkin.ts (with a texture or a material of its own) plus, for some of
// them, repeated pieces on it: inflated cushions, the bars of a truss, the frame of a glass wall.
// Pure functions: no React, no three.js. The pieces are unit-box matrices (or unit-sphere for the
// cushions), one per piece, for an InstancedMesh.
//
//   concrete  ┌──┬──┬──┐   metal  ║║║║║║║║   cushions  (  )(  )(  )   truss  ╲╱╲╱╲╱   glass  │ │ │ │
//             ├──┼──┼──┤          ║║║║║║║║             (  )(  )(  )          ╱╲╱╲╱╲          ├─┼─┼─┤
//             └──┴──┴──┘          ║║║║║║║║             (  )(  )(  )          ╲╱╲╱╲╱          │ │ │ │

import { STYLE_OFFSET } from './catalog/facadeDepth'
import { facadeDesign } from './catalog/facades'
import { facadeSkin, type SkinSection, skinLength, skinPoint } from './facadeSkin'
import { cross, type Vec3 } from './meshBuilder'
import type { StadiumSpec } from './spec'

/** The styles of phase 17. The designs of the catalogue (phase 29) are built in core/catalog/. */
export type FacadeStyleName = Exclude<NonNullable<StadiumSpec['facade']>['style'], 'catalog'>

export { STYLE_OFFSET }
/** Cushions: size (along × up) and how far they bulge out. */
export const CUSHION_WIDTH = 3.6
export const CUSHION_HEIGHT = 2.4
export const CUSHION_BULGE = 0.55
/** Truss: width and height of one bay, and thickness of its bars. */
export const TRUSS_BAY = 6
export const TRUSS_LEVEL = 6
export const TRUSS_BAR = 0.22
/** Glass: distance between the uprights and between the crossbars, and their size. */
export const MULLION_SPACING = 1.5
export const TRANSOM_SPACING = 3
export const MULLION_SIZE = 0.12

/** The color of a facade: the one chosen, or the default of its style. */
export function facadeColor(facade: NonNullable<StadiumSpec['facade']>, colors: StadiumSpec['meta']['colors']): string {
  if (facade.color) return facade.color
  switch (facade.style) {
    case 'concrete':
      return '#9c9a94'
    case 'metal':
      return colors.primary
    case 'cushions':
      return '#f2f4f7'
    case 'truss':
      return colors.secondary
    case 'glass':
      return '#7fb3c4'
    case 'catalog': {
      const main = facadeDesign(facade.design)?.main ?? 'primary'
      return main === 'primary' || main === 'secondary' ? colors[main] : main
    }
  }
}

export interface FacadePieces {
  sections: SkinSection[]
  /** Cushions (unit sphere scaled: width, height, bulge), bars (unit box) or frame (unit box). */
  pieces: Float32Array
}

/** One piece: axes along the skin, up and outward (scaled), centered at `center`. */
function writePiece(out: number[], center: Vec3, along: Vec3, up: Vec3, normal: Vec3, w: number, h: number, d: number) {
  out.push(along[0] * w, along[1] * w, along[2] * w, 0, up[0] * h, up[1] * h, up[2] * h, 0)
  out.push(normal[0] * d, normal[1] * d, normal[2] * d, 0, center[0], center[1], center[2], 1)
}

/** A bar from p to q lying on the skin (thickness TRUSS_BAR), pushed out by `out` along the normal. */
function writeBar(out: number[], p: Vec3, q: Vec3, normal: Vec3, thickness: number, standOut: number) {
  const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  const length = Math.hypot(...d) || 1
  const side = cross(normal, [d[0] / length, d[1] / length, d[2] / length])
  const center: Vec3 = [(p[0] + q[0]) / 2 + normal[0] * standOut, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + normal[2] * standOut]
  writePiece(out, center, [d[0] / length, d[1] / length, d[2] / length], side, normal, length, thickness, thickness)
}

/** How many equal parts of about `size` fit in `length` (at least one). */
const parts = (length: number, size: number) => Math.max(1, Math.round(length / size))

/** The skin and the pieces of a facade style. Empty without a facade block. */
export function buildFacadePieces(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'facade'> & Partial<Pick<StadiumSpec, 'site'>>): FacadePieces {
  const out: number[] = []
  if (!spec.facade || spec.facade.style === 'catalog') return { sections: [], pieces: new Float32Array() }
  const sections = facadeSkin(spec, STYLE_OFFSET)
  const style = spec.facade.style
  for (const section of sections) {
    const length = skinLength(section)
    const height = section.top - section.bottom
    if (style === 'cushions') {
      const columns = parts(length, CUSHION_WIDTH)
      const rows = parts(height, CUSHION_HEIGHT)
      const w = length / columns
      const h = height / rows
      for (let row = 0; row < rows; row++) {
        // Every other row is shifted by half a cushion (like a brick wall).
        const shift = row % 2 === 1 ? 0.5 : 0
        for (let column = 0; column < columns; column++) {
          const s = (column + 0.5 + shift) * w
          if (s > length) continue
          const { position, along, normal } = skinPoint(section, s, section.bottom + (row + 0.5) * h)
          // The sphere is centered on the skin: only its outer half shows (the inner half is behind the wall).
          writePiece(out, position, along, [0, 1, 0], normal, w * 0.96, h * 0.94, CUSHION_BULGE * 2)
        }
      }
    } else if (style === 'truss') {
      const bays = parts(length, TRUSS_BAY)
      const levels = parts(height, TRUSS_LEVEL)
      const at = (bay: number, level: number) => skinPoint(section, (bay * length) / bays, section.bottom + (level * height) / levels)
      for (let level = 0; level <= levels; level++) {
        for (let bay = 0; bay <= bays; bay++) {
          const here = at(bay, level)
          const standOut = TRUSS_BAR / 2
          // Uprights and chords: along each line of the grid.
          if (level < levels) writeBar(out, here.position, at(bay, level + 1).position, here.normal, TRUSS_BAR, standOut)
          if (bay < bays) writeBar(out, here.position, at(bay + 1, level).position, here.normal, TRUSS_BAR, standOut)
          // An X in every bay.
          if (level < levels && bay < bays) {
            writeBar(out, here.position, at(bay + 1, level + 1).position, here.normal, TRUSS_BAR * 0.7, standOut * 2)
            writeBar(out, at(bay, level + 1).position, at(bay + 1, level).position, here.normal, TRUSS_BAR * 0.7, standOut * 2)
          }
        }
      }
    } else if (style === 'glass') {
      const columns = parts(length, MULLION_SPACING)
      const rows = parts(height, TRANSOM_SPACING)
      for (let column = 0; column <= columns; column++) {
        const s = (column * length) / columns
        const { position, along, normal } = skinPoint(section, s, (section.bottom + section.top) / 2)
        writePiece(out, [position[0] + normal[0] * MULLION_SIZE, position[1], position[2] + normal[2] * MULLION_SIZE], along, [0, 1, 0], normal, MULLION_SIZE, height, MULLION_SIZE * 2)
      }
      for (let row = 0; row <= rows; row++) {
        const y = section.bottom + (row * height) / rows
        for (let column = 0; column < columns; column++) {
          const p = skinPoint(section, (column * length) / columns, y)
          const q = skinPoint(section, ((column + 1) * length) / columns, y)
          writeBar(out, p.position, q.position, p.normal, MULLION_SIZE, MULLION_SIZE)
        }
      }
    }
  }
  return { sections, pieces: new Float32Array(out) }
}
