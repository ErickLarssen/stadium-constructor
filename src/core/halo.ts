// The halo (phase 15, step 5): a tall, continuous band of video screens hung from the roof all
// around the field, with the steel truss that holds it seen above it. Pure functions: no React,
// no three.js.
//
//   seen from above: a rounded rectangle          seen from the side (one point of the band)
//   just behind the front edge of the roof            ════════════ roof
//                                                     ╲╱╲╱╲╱╲╱╲  <- truss (TRUSS_GAP)
//     ╭──────────────────────────╮                  ┌──┐
//     │                          │      field <-    │  │  <- band: screens on both faces,
//     │          field           │      inner face  │  │     tilted HALO_TILT toward the grass
//     │                          │      (screens)   └──┘     outer face (screens) looks at
//     ╰──────────────────────────╯                            the upper tiers
//
// The outline is a rounded rectangle around the field: its corners are centered on the field
// corners (so in a rounded stadium it follows the edge of the roof). It needs a full roof on
// every side and corner (spec validation) and stands on all four sides (to hang from); it does
// not touch the retractable roof, whose panels slide ABOVE the fixed roof.
// The screens show the same picture as every video screen, in 16:9 panels along the band.

import { cross, type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { roofLook } from './catalog/roofs'
import { roofUnderside, stadiumRoofSpans } from './roofGeometry'
import { narrowestSpan, roofWarp } from './roofShape'
import { HEADROOM, MIN_SCREEN_HEIGHT, profileAt, samePlacement, SCREEN_ASPECT, type ScreenSize, standHeightAt } from './screens'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { isFullRoof, type StadiumSpec } from './spec'
import { resolveTiers, tierAt } from './tierLayout'
import type { StripPanel } from './tierStrips'

/** Height of the band for each size (the screens are 16:9 panels of that height). */
export const HALO_HEIGHTS: Record<ScreenSize, number> = { small: 5, medium: 7, large: 9 }
/** How far behind the front edge of the roof the band hangs (under the roof). */
export const HALO_INSET = 1
/** Thickness of the band (between its two faces). */
export const HALO_DEPTH = 0.8
/** The faces lean this much: the inner one looks down at the grass, the outer one up at the stands. */
export const HALO_TILT = (10 * Math.PI) / 180
/** Room for the truss between the top of the band and the roof. */
export const TRUSS_GAP = 2.5
/** Distance between two posts of the truss, and the thickness of its bars. */
const TRUSS_BAY = 6
const BAR = 0.15
/** The longest straight piece of the band (the rounded corners are made of such pieces). */
const PIECE_LENGTH = 1.5

type HaloSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'screens'>

const SIDES = ['north', 'east', 'south', 'west'] as const

/** Why the halo can not be built: no full roof everywhere, or a side without stands (nothing to hang from). */
export function haloBlocker(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): 'roof' | 'stands' | null {
  if (!isFullRoof(spec.roof)) return 'roof'
  const layout = resolvePlanLayout(spec)
  const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
  const hung = SIDES.every((side) => spans.some((s) => s.placement.kind === 'side' && s.placement.side === side))
  return hung ? null : 'stands'
}

/** The rounded rectangle of the halo (bottom of its inner face), centered on the field. */
export interface HaloOutline {
  /** Half length (X) and half width (Z) of the rectangle. */
  halfX: number
  halfZ: number
  /** Radius of the corners; their centers are at (±(halfX - radius), ±(halfZ - radius)). */
  radius: number
  /** Bottom and top of the band. */
  bottom: number
  top: number
}

/** Where the halo goes and how tall it is, or null if it can not be built (or is not chosen). */
export function haloOutline(spec: HaloSpec): HaloOutline | null {
  if (!spec.screens?.positions.includes('halo') || haloBlocker(spec)) return null
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  // With roof points (phase 30) the halo, a regular band, goes where there is roof everywhere: as far in
  // as the point that reaches least, and under the lowest one.
  const warp = roofWarp(spec)
  const spans = stadiumRoofSpans(tiers, spec.roof, layout).map(({ placement, span }) => ({ placement, span: warp ? narrowestSpan(span, warp) : span }))
  const spanOf = (side: (typeof SIDES)[number]) => spans.find((s) => s.placement.kind === 'side' && s.placement.side === side)!.span
  const out = (side: (typeof SIDES)[number]) => spanOf(side).dFront + HALO_INSET
  const a = Math.min(out('north'), out('south'))
  const b = Math.min(out('east'), out('west'))
  // The band hangs TRUSS_GAP under the lowest roof edge, and keeps HEADROOM over the seats under it.
  let roofY = Infinity
  let seats = 0
  for (const { placement, span } of spans) {
    const d = span.dFront + HALO_INSET
    roofY = Math.min(roofY, profileAt(roofUnderside(span, roofLook(spec.roof)) as [number, number][], d))
    const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement))).map((tier) => tierAt(tier, placement))
    seats = Math.max(seats, standHeightAt(built, d))
  }
  const top = roofY - TRUSS_GAP
  const size = spec.screens.size
  const height = Math.min(HALO_HEIGHTS[size], top - seats - HEADROOM)
  if (height < MIN_SCREEN_HEIGHT) return null
  return { halfX: spec.field.length / 2 + a, halfZ: spec.field.width / 2 + b, radius: Math.min(a, b), bottom: top - height, top }
}

/** One point of the outline: position (offset `o` outward from the base outline) and the outward direction. */
interface OutlinePoint {
  x: number
  z: number
  /** Outward unit vector (horizontal). */
  nx: number
  nz: number
}

/**
 * The outline as a path of `s` (meters along the base outline, 0 = middle of the north side,
 * going toward +Z): returns a function giving the point at s with an outward offset o.
 */
export function outlinePath(outline: HaloOutline): { length: number; at: (s: number, o: number) => OutlinePoint; corners: number[] } {
  const { halfX, halfZ, radius: r } = outline
  const cx = halfX - r
  const cz = halfZ - r
  const arc = (Math.PI / 2) * r
  // Pieces in order: half of the north side, NE corner, east side, SE corner, south side, SW corner, west side, NW corner, half north.
  type Piece = { length: number; at: (t: number, o: number) => OutlinePoint }
  const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number): Piece => ({
    length: Math.hypot(x1 - x0, z1 - z0),
    at: (t, o) => ({ x: x0 + (x1 - x0) * t + nx * o, z: z0 + (z1 - z0) * t + nz * o, nx, nz }),
  })
  const corner = (ox: number, oz: number, from: number): Piece => ({
    length: arc,
    at: (t, o) => {
      const angle = from + (t * Math.PI) / 2
      const nx = Math.cos(angle)
      const nz = Math.sin(angle)
      return { x: ox + nx * (r + o), z: oz + nz * (r + o), nx, nz }
    },
  })
  const pieces: Piece[] = [
    line(halfX, 0, halfX, cz, 1, 0),
    corner(cx, cz, 0),
    line(cx, halfZ, -cx, halfZ, 0, 1),
    corner(-cx, cz, Math.PI / 2),
    line(-halfX, cz, -halfX, -cz, -1, 0),
    corner(-cx, -cz, Math.PI),
    line(-cx, -halfZ, cx, -halfZ, 0, -1),
    corner(cx, -cz, (3 * Math.PI) / 2),
    line(halfX, -cz, halfX, 0, 1, 0),
  ]
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0)
  // Where the rounded corners start and end (so the panels can be cut there into short pieces).
  const corners: number[] = []
  let walked = 0
  for (const piece of pieces) {
    corners.push(walked)
    walked += piece.length
  }
  corners.push(length)
  return {
    length,
    corners,
    at: (s, o) => {
      let rest = Math.min(Math.max(s, 0), length)
      for (const piece of pieces) {
        if (rest <= piece.length || piece === pieces[pieces.length - 1]) return piece.at(piece.length > 0 ? Math.min(1, rest / piece.length) : 0, o)
        rest -= piece.length
      }
      return pieces[0].at(0, o)
    },
  }
}

export interface HaloMesh {
  /** The screen panels of both faces (each shows the whole picture: u 0..1 left to right, v 0..1 bottom to top). */
  panels: StripPanel[]
  /** Top and bottom of the band (dark). */
  shell: MeshData
  /** The truss above the band: unit-box matrices (world). */
  truss: Float32Array
  outline: HaloOutline
}

/** A bar (unit box) from p to q, BAR thick. Works at any angle, vertical included. */
function writeBar(out: number[], p: Vec3, q: Vec3) {
  const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  const length = Math.hypot(...d) || 1
  const unit: Vec3 = [d[0] / length, d[1] / length, d[2] / length]
  let side = cross(unit, [0, 1, 0])
  if (Math.hypot(...side) < 1e-6) side = [1, 0, 0]
  const sideLength = Math.hypot(...side)
  side = [side[0] / sideLength, side[1] / sideLength, side[2] / sideLength]
  const third = cross(side, unit)
  out.push(side[0] * BAR, side[1] * BAR, side[2] * BAR, 0, d[0], d[1], d[2], 0, third[0] * BAR, third[1] * BAR, third[2] * BAR, 0)
  out.push((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1)
}

/** The halo of a stadium (null when it is not chosen or can not be built). World coordinates. */
export function buildHalo(spec: HaloSpec): HaloMesh | null {
  const outline = haloOutline(spec)
  if (!outline) return null
  const path = outlinePath(outline)
  const height = outline.top - outline.bottom
  // The faces lean: the top of the band is `lean` farther in than its bottom.
  const lean = height * Math.tan(HALO_TILT)
  const panelCount = Math.max(4, Math.round(path.length / (height * SCREEN_ASPECT)))
  const panelLength = path.length / panelCount

  const panels: StripPanel[] = []
  // face: 0 = inner (looks at the field, down), 1 = outer (looks at the stands, up).
  for (const face of [0, 1] as const) {
    const base = face === 0 ? 0 : HALO_DEPTH
    for (let k = 0; k < panelCount; k++) {
      const s0 = k * panelLength
      const s1 = (k + 1) * panelLength
      // Cut the panel into short straight pieces (and at the corner joints, so curves stay curved).
      const cuts = [s0, ...path.corners.filter((c) => c > s0 + 1e-6 && c < s1 - 1e-6), s1]
      const stops: number[] = []
      for (let i = 0; i < cuts.length - 1; i++) {
        const n = Math.max(1, Math.ceil((cuts[i + 1] - cuts[i]) / PIECE_LENGTH))
        for (let j = 0; j < n; j++) stops.push(cuts[i] + ((cuts[i + 1] - cuts[i]) * j) / n)
      }
      stops.push(s1)
      const positions: number[] = []
      const normals: number[] = []
      const uvs: number[] = []
      // Someone on the field looking at the band sees s grow to their right (on the north side, s
      // runs toward +Z, which is the right when looking along +X); from the stands, to their left.
      // So u grows with s on the inner face and against it on the outer face.
      const u = (s: number) => (face === 0 ? (s - s0) / panelLength : 1 - (s - s0) / panelLength)
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i]
        const b = stops[i + 1]
        const corner = (s: number, top: boolean): Vec3 => {
          const p = path.at(s, base - (top ? lean : 0))
          return [p.x, top ? outline.top : outline.bottom, p.z]
        }
        const mid = path.at((a + b) / 2, base)
        // Inner face: inward and down; outer face: outward and up.
        const sign = face === 0 ? -1 : 1
        const normal: Vec3 = [sign * mid.nx * Math.cos(HALO_TILT), sign * Math.sin(HALO_TILT), sign * mid.nz * Math.cos(HALO_TILT)]
        const quad: [Vec3, number, number][] = [
          [corner(a, false), u(a), 0],
          [corner(b, false), u(b), 0],
          [corner(b, true), u(b), 1],
          [corner(a, false), u(a), 0],
          [corner(b, true), u(b), 1],
          [corner(a, true), u(a), 1],
        ]
        // Keep the triangles facing their normal (three.js only draws the front).
        const [p0, p1, p2] = [quad[0][0], quad[1][0], quad[2][0]]
        const facing = cross([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]])
        const reversed = facing[0] * normal[0] + facing[1] * normal[1] + facing[2] * normal[2] < 0
        const ordered = reversed ? [quad[0], quad[2], quad[1], quad[3], quad[5], quad[4]] : quad
        for (const [point, pu, pv] of ordered) {
          positions.push(...point)
          normals.push(...normal)
          uvs.push(pu, pv)
        }
      }
      panels.push({ positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs) })
    }
  }

  // Shell: the bottom and the top of the band, between the two faces.
  const shell = new TriangleBuilder()
  const truss: number[] = []
  const steps: number[] = []
  for (let i = 0; i < path.corners.length - 1; i++) {
    const n = Math.max(1, Math.ceil((path.corners[i + 1] - path.corners[i]) / PIECE_LENGTH))
    for (let j = 0; j < n; j++) steps.push(path.corners[i] + ((path.corners[i + 1] - path.corners[i]) * j) / n)
  }
  steps.push(path.length)
  for (let i = 0; i < steps.length - 1; i++) {
    for (const top of [false, true]) {
      const y = top ? outline.top : outline.bottom
      const shift = top ? lean : 0
      const p = (s: number, o: number): Vec3 => {
        const point = path.at(s, o - shift)
        return [point.x, y, point.z]
      }
      shell.quad(p(steps[i], 0), p(steps[i + 1], 0), p(steps[i + 1], HALO_DEPTH), p(steps[i], HALO_DEPTH), [0, top ? 1 : -1, 0])
    }
  }

  // Truss: two chords (bottom and top) along the middle of the band, posts every TRUSS_BAY, and a
  // diagonal in every bay.
  const middle = HALO_DEPTH / 2 - lean
  const roof = outline.top + TRUSS_GAP
  const bays = Math.max(4, Math.round(path.length / TRUSS_BAY))
  const point = (s: number, y: number): Vec3 => {
    const p = path.at(s, middle)
    return [p.x, y, p.z]
  }
  for (let k = 0; k < bays; k++) {
    const s0 = (path.length * k) / bays
    const s1 = (path.length * (k + 1)) / bays
    writeBar(truss, point(s0, outline.top), point(s0, roof))
    writeBar(truss, point(s0, outline.top + BAR), point(s1, outline.top + BAR))
    writeBar(truss, point(s0, roof - BAR), point(s1, roof - BAR))
    writeBar(truss, point(s0, outline.top + BAR), point(s1, roof - BAR))
  }
  return { panels, shell: shell.build(), truss: new Float32Array(truss), outline }
}
