// The small pictures of the roof gallery (phase 30, step 5): a whole small stadium, built by the same
// engines as the scene and painted here triangle by triangle, keeping at each dot the nearest one. No 3D here.

import { colorRamp } from '../core/catalog/paintPicture'
import type { LayerPieces } from '../core/catalog/pieces'
import { buildRoofBars } from '../core/catalog/roofBars'
import { buildRoofCrown } from '../core/catalog/roofCrown'
import { applyRoofEntry } from '../core/catalog/roofEntries'
import { buildRoofPieces } from '../core/catalog/roofPieces'
import { roofLook, roofPalette, ROOFS } from '../core/catalog/roofs'
import type { RoofDesign } from '../core/catalog/roofTypes'
import { pieceShape } from '../core/catalog/shapes'
import { toneHex } from '../core/catalog/tones'
import type { LayerColors } from '../core/catalog/types'
import { type MeshData, pathSurface, TriangleBuilder, type Vec3 } from '../core/meshBuilder'
import { buildRetractableRoof } from '../core/retractableRoof'
import { buildSectionRoofParts, stadiumRoofSpans } from '../core/roofGeometry'
import { localWarp, roofWarp } from '../core/roofShape'
import { buildRoofStructure } from '../core/roofStructure'
import { resolvePlanLayout, sectionPlan } from '../core/sectionPlan'
import { createDefaultSpec, createTierSections, type StadiumSpec } from '../core/spec'
import { applyTransform, sectionTransform } from '../core/standGeometry'
import { resolveTiers } from '../core/tierLayout'
import { PICTURE_HEIGHT, PICTURE_WIDTH } from './facadePicture'

/** Drawn this many times bigger, so thin bars stay smooth when the page shrinks the picture. */
const DETAIL = 2.5
const STEEL = '#8a8f96'
/** The viewer: turned around the stadium and looking down (radians). */
const [TURN, DOWN] = [0.62, 0.72]
const LIGHT: Vec3 = [0.3, 0.85, 0.43]
/** How much of the light the see-through finishes keep (like in the scene). */
const OPACITY: Record<string, number> = { glass: 0.5, fabric: 0.94 }

/** A small stadium with one tier, so each fold and each bar is big enough to be seen (a look). */
function previewSpec(colors: StadiumSpec['meta']['colors'], id: string): StadiumSpec {
  const spec = createDefaultSpec()
  spec.meta.colors = colors
  spec.field = { ...spec.field, length: 62, width: 40 }
  spec.tiers = [{ ...spec.tiers[0], rows: 26, rowDepth: 1.2, riserHeight: 0.75, topRiserHeight: 0.75, setback: 5, sections: createTierSections('tier-0', true, true) }]
  spec.roof = applyRoofEntry(spec.roof, id)
  return spec
}

/** Triangles on their way to the picture: three points (right, up, toward the viewer), color and opacity. */
interface Drawing {
  points: number[]
  colors: number[]
  alpha: number[]
}

const [ct, st, cd, sd] = [Math.cos(TURN), Math.sin(TURN), Math.cos(DOWN), Math.sin(DOWN)]
/** World point -> right, up and toward the viewer. */
const view = (p: Vec3): Vec3 => {
  const x = p[0] * ct - p[2] * st
  const z = p[0] * st + p[2] * ct
  return [x, p[1] * cd - z * sd, p[1] * sd + z * cd]
}

/** Adds a triangle. `solid`: a closed shape, whose faces turned away are not seen. */
function add(out: Drawing, a: Vec3, b: Vec3, c: Vec3, rgb: readonly number[], alpha: number, solid: boolean) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const size = Math.hypot(n[0], n[1], n[2])
  if (size < 1e-9) return
  const toward = (n[0] * st + n[2] * ct) * cd + n[1] * sd
  if (solid && toward <= 0) return
  const side = (toward < 0 ? -1 : 1) / size
  const light = 0.42 + 0.62 * Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) * side)
  out.points.push(...view(a), ...view(b), ...view(c))
  out.colors.push(rgb[0] * light, rgb[1] * light, rgb[2] * light)
  out.alpha.push(alpha)
}

const rgbOf = (hex: string) => colorRamp([hex])(0)

function addMesh(out: Drawing, mesh: MeshData, world: (p: Vec3) => Vec3, color: (vertex: number) => readonly number[], alpha = 1, solid = true) {
  const p = mesh.positions
  for (let i = 0; i < p.length; i += 9) {
    const at = (k: number) => world([p[i + k], p[i + k + 1], p[i + k + 2]])
    add(out, at(0), at(3), at(6), color(i / 3), alpha, solid)
  }
}

/** Copies of a shape, one per matrix. */
function addCopies(out: Drawing, shape: MeshData, matrices: Float32Array, world: (p: Vec3) => Vec3, color: (copy: number) => readonly number[], alpha = 1) {
  for (let i = 0; i < matrices.length; i += 16) {
    const axis = (p: Vec3, c: number) => matrices[i + c] * p[0] + matrices[i + 4 + c] * p[1] + matrices[i + 8 + c] * p[2] + matrices[i + 12 + c]
    const own = color(i / 16)
    addMesh(out, shape, (p) => world([axis(p, 0), axis(p, 1), axis(p, 2)]), () => own, alpha)
  }
}

const same = (p: Vec3) => p

/** In the scene the metal roof is smooth with a picture of ribs on it; here the ribs are real folds (a look). */
const RIBBED: RoofDesign = { ...ROOFS[0], surface: { form: 'pleat', bay: 4, rise: 1 } }

/** Draws a roof of the gallery; returns the picture as a data URL. */
export function roofPicture(id: string, clubColors: StadiumSpec['meta']['colors']): string {
  const spec = previewSpec(clubColors, id)
  const { roof, field } = spec
  const look = roofLook(roof)
  const design = typeof look === 'string' ? null : look
  const palette = design && roofPalette(design, roof, clubColors)
  const layout = resolvePlanLayout(spec)
  const warp = roofWarp(spec)
  const spans = stadiumRoofSpans(resolveTiers(spec.tiers), roof, layout)
  const [wall, seats, steel, plain] = [rgbOf(clubColors.primary), rgbOf(clubColors.seat), rgbOf(STEEL), rgbOf(roof.color)]
  const out: Drawing = { points: [], colors: [], alpha: [] }
  // Trusses are under the roof: it is drawn a little see-through, so they show.
  const slabOpacity = roof.structure === 'truss' ? 0.75 : (OPACITY[design?.finish ?? ''] ?? 1)
  const [x, z] = [field.length / 2 + 4, field.width / 2 + 4]
  const grass = rgbOf('#3f8f3a')
  add(out, [-x, 0, -z], [x, 0, -z], [x, 0, z], grass, 1, false)
  add(out, [-x, 0, -z], [x, 0, z], [-x, 0, z], grass, 1, false)

  for (const { placement, span } of spans) {
    const transform = sectionTransform(placement, field)
    const world = (p: Vec3) => applyTransform(transform, p)
    const { path } = sectionPlan(placement, layout, field)
    const stand = new TriangleBuilder()
    pathSurface(stand, path, [5, 1], [span.dBack, span.standTop], [-0.5, 0.85])
    addMesh(out, stand.build(), world, () => seats, 1, false)
    const parts = buildSectionRoofParts(placement, span, field, layout, look === 'metal' ? RIBBED : look, warp)
    const tones = design && palette ? (design.surface.colors ?? ['main' as const]).map((tone) => rgbOf(toneHex(tone, palette))) : [plain]
    addMesh(out, parts.slab, world, (v) => tones[parts.tones?.[v] ?? 0], slabOpacity, false)
    addMesh(out, parts.backWall, world, () => wall)
    const frame = design?.frame && palette ? rgbOf(toneHex(design.frame.color, palette)) : steel
    addMesh(out, parts.frame, world, () => frame)
    if (parts.edge && design?.edge && palette) {
      const edge = rgbOf(toneHex(design.edge.color, palette))
      addMesh(out, parts.edge, world, () => edge)
    }
    if (roof.structure) {
      const copies = buildRoofStructure(roof.structure, span, path, look, warp ? localWarp(warp.over(span).move, placement, field) : undefined)
      addCopies(out, copies.unit, copies.matrices, world, () => steel)
    }
  }
  if (palette) {
    const crown = buildRoofCrown(spec)
    const layers: { layer: LayerColors; pieces: LayerPieces }[] = [...buildRoofPieces(spec), ...buildRoofBars(spec), ...(crown ? [crown] : [])]
    for (const { layer, pieces } of layers) {
      const ramp = colorRamp(layer.colors.map((tone) => toneHex(tone, palette)))
      addCopies(out, pieceShape(pieces.shape), pieces.matrices, same, (i) => ramp(pieces.tones[i]).map((c) => c * pieces.shades[i]), layer.opacity ?? 1)
    }
  }
  const panels = roof.retractable && buildRetractableRoof(spans, field, layout, look, warp)
  if (panels) {
    addMesh(out, panels.rails, same, () => steel)
    // Half open, so the field shows.
    panels.panels.forEach((panel, i) => addMesh(out, panel, ([px, py, pz]) => [px, py, pz + panels.slide[i] * 0.6], () => plain))
  }
  return paint(out)
}

/** Fits the triangles in the picture and paints them: the solid ones, then the see-through ones over them. */
function paint({ points, colors, alpha }: Drawing): string {
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity]
  for (let i = 0; i < points.length; i += 3) {
    left = Math.min(left, points[i])
    right = Math.max(right, points[i])
    low = Math.min(low, points[i + 1])
    high = Math.max(high, points[i + 1])
  }
  const canvas = document.createElement('canvas')
  const width = (canvas.width = Math.round(PICTURE_WIDTH * DETAIL))
  const height = (canvas.height = Math.round(PICTURE_HEIGHT * DETAIL))
  const scale = 0.94 * Math.min(width / (right - left), height / (high - low))
  const px = (i: number) => width / 2 + (points[i] - (left + right) / 2) * scale
  const py = (i: number) => height / 2 - (points[i + 1] - (low + high) / 2) * scale
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(width, height)
  const nearest = new Float32Array(width * height).fill(-Infinity)

  const dot = (k: number, depth: number, t: number, opacity: number) => {
    if (depth <= nearest[k]) return
    nearest[k] = depth
    for (let i = 0; i < 3; i++) image.data[k * 4 + i] = image.data[k * 4 + i] * (1 - opacity) + colors[t * 3 + i] * opacity
    image.data[k * 4 + 3] = 255
  }
  const fill = (t: number) => {
    const o = t * 9
    const [ax, ay, bx, by, cx, cy] = [px(o), py(o), px(o + 3), py(o + 3), px(o + 6), py(o + 6)]
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    const opacity = alpha[t]
    const long = Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(cx - bx, cy - by), Math.hypot(ax - cx, ay - cy))
    // Thinner than two dots (a cable): a line of dots, or most of it would fall between them.
    if (opacity === 1 && Math.abs(area) < 2 * long) {
      const [from, to] = long === Math.hypot(bx - ax, by - ay) ? [0, 3] : long === Math.hypot(cx - bx, cy - by) ? [3, 6] : [6, 0]
      for (let step = 0; step <= long; step++) {
        const along = long > 0 ? step / long : 0
        const at = (k: number) => points[o + from + k] * (1 - along) + points[o + to + k] * along
        const x = Math.floor(px(o + from) * (1 - along) + px(o + to) * along)
        const y = Math.floor(py(o + from) * (1 - along) + py(o + to) * along)
        for (const k of [y * width + x, y * width + x + 1, (y + 1) * width + x]) dot(k, at(2), t, 1)
      }
      return
    }
    if (Math.abs(area) < 1e-6) return
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= Math.min(height - 1, Math.max(ay, by, cy) - 0.5); y++) {
      for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); x <= Math.min(width - 1, Math.max(ax, bx, cx) - 0.5); x++) {
        // How close the dot is to each corner, 0 to 1 (outside the triangle one of them is negative).
        const b = ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / area
        const c = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / area
        if (b < 0 || c < 0 || b + c > 1) continue
        const depth = points[o + 2] * (1 - b - c) + points[o + 5] * b + points[o + 8] * c
        const k = y * width + x
        dot(k, depth, t, opacity)
      }
    }
  }
  alpha.forEach((value, t) => value === 1 && fill(t))
  alpha.forEach((value, t) => value < 1 && fill(t))
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL('image/webp', 0.85)
}
