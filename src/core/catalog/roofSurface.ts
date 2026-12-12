// The surface, the steel frame and the front edge of a catalogue roof (phase 30), for one piece of roof
// (a side or a corner), in its local frame. Pure functions: no React, no three.js.
//
// Every form is a height over the underside line, at a place (u, v) of the roof:
//   u = which fold or tent along the edge (whole numbers are the joints between two of them)
//   v = from the back wall (0) to the front edge (1)
// It is always 0 at the back wall, where the roof meets the wall, the eaves and the facade.

import { block, cross, type MeshData, pathSurface, type PlanPath, pointAtFraction, polylineLength, type ProfilePoint, TriangleBuilder, type Vec3 } from '../meshBuilder'
import { moveMesh } from '../roofShape'
import { hash } from './hash'
import type { RoofDesign, RoofForm, RoofSurface } from './roofTypes'

/** Where the roof is, seen from the side: distances from the field line and heights of the underside. */
export interface RoofLine {
  dFront: number
  /** The back of the roof, over the back wall. */
  back: number
  heightFront: number
  heightBack: number
}

/** Sizes a surface has when its row does not say (a look). */
const DEFAULT = { bay: 10, row: 10, rise: 1, thickness: 0.3, grow: 0.2 }
/** Longest step of the grid, so a roof bent by its points still looks round. */
const GRID_STEP = 4
/** Forms with folds across the roof too, not only along the edge. */
const IN_ROWS: readonly RoofForm[] = ['origami', 'puff', 'peak', 'pyramid', 'courses', 'vault', 'facet']
/** Forms whose cells are cut along their ridges, from the corner of each tent to its top. */
const RIDGED: readonly RoofForm[] = ['puff', 'peak', 'pyramid']

/** Forms with curves: the light is smooth between their triangles. */
const CURVED: readonly RoofForm[] = ['hull', 'puff', 'lip', 'peak', 'sail', 'vault', 'petal']

/** Steps of the grid in one bay and in one row: enough for the curves of each form. */
const STEPS: Partial<Record<RoofForm, [number, number]>> = {
  pleat: [2, 5],
  origami: [2, 1],
  hull: [8, 8],
  puff: [6, 6],
  lip: [2, 14],
  peak: [8, 8],
  pyramid: [4, 4],
  sail: [4, 8],
  vault: [1, 3],
}

/** Whole number of rows of a surface on a roof this deep. */
export function rowCount(surface: RoofSurface, depth: number): number {
  return IN_ROWS.includes(surface.form) ? Math.max(1, Math.round(depth / (surface.row ?? DEFAULT.row))) : 1
}

/** One petal, from the side under its neighbor (x = 0) to the side over the next one (x = 1). */
function petalHeight(surface: RoofSurface, x: number, v: number): number {
  const curl = surface.curl ?? 0
  const over = Math.min(1, v / (surface.grow ?? DEFAULT.grow)) * x ** 0.8
  const tip = Math.max(0, (v - 0.4) / 0.6) ** 2 * Math.max(0, Math.sin(Math.PI * x)) ** 0.6
  return (surface.rise ?? DEFAULT.rise) * ((1 - curl) * over + curl * tip)
}

/** Height over the underside line (meters) at (u, v); `rows` as in rowCount. */
export function surfaceHeight(surface: RoofSurface, u: number, v: number, rows: number): number {
  const rise = surface.rise ?? DEFAULT.rise
  const x = 2 * (u - Math.floor(u)) - 1 // -1 to 1 across one bay
  const w = v * rows
  const z = 2 * (w - Math.min(rows - 1, Math.floor(w))) - 1 // -1 to 1 across one row
  switch (surface.form) {
    case 'slab':
    case 'open':
    case 'courses':
      return 0
    case 'pleat':
      return rise * (1 - Math.abs(x)) * Math.min(1, v / (surface.grow ?? DEFAULT.grow))
    case 'origami': {
      // Corners of the grid up and down like a chessboard; the first row lies on the wall.
      const j = Math.round(w)
      return j > 0 && (Math.round(u * 2) + j) % 2 === 0 ? rise : 0
    }
    case 'hull':
      // Full in the middle, closed at both ends like a boat, with a sharp keel.
      return rise * (1 - Math.abs(x)) ** 0.6 * Math.max(0, Math.sin(Math.PI * Math.min(1, v * 0.88))) ** 0.7
    case 'puff':
      return rise * Math.max(0, (1 - x * x) * (1 - z * z)) ** 0.5
    case 'lip':
      return rise * Math.max(0, (v - 0.55) / 0.45) ** 2
    case 'peak':
      return rise * Math.max(0, 1 - Math.hypot(x, z)) ** 1.8
    case 'pyramid':
      return rise * (1 - Math.max(Math.abs(x), Math.abs(z)))
    case 'vault':
    case 'facet':
      // Steeper at the back, so it reads as a dome from the outside.
      return rise * Math.max(0, Math.sin(Math.PI * Math.min(1, v) ** 0.8))
    case 'petal': {
      const s = u - (surface.twist ?? 0) * v
      return petalHeight(surface, s - Math.floor(s), v)
    }
    case 'sail': {
      // A twisted sheet: one front corner of each bay is up and the next one down.
      const side = Math.floor(u) % 2 === 0 ? (x + 1) / 2 : (1 - x) / 2
      return rise * side * v
    }
  }
}

/** Highest point of the surface over the underside line at v, its thickness included. */
export function surfaceTop(surface: RoofSurface, v: number, depth: number): number {
  if (surface.form === 'slab') return surface.thickness ?? DEFAULT.thickness
  if (surface.form === 'courses') return surface.rise ?? DEFAULT.rise
  const rows = rowCount(surface, depth)
  let top = 0
  for (let k = 0; k < 16; k++) top = Math.max(top, surfaceHeight(surface, k / 8, v, rows))
  return surface.form === 'petal' ? Math.max(top, petalHeight(surface, 1, v)) : top
}

/** Highest point of the whole roof over the underside line, posts, pieces and bars included (not the tall structure of roofCrown.ts). */
export function designTop({ surface, frame, pieces, bars }: RoofDesign): number {
  const own = surface.form === 'slab' ? (surface.thickness ?? DEFAULT.thickness) : surface.form === 'open' ? 0 : (surface.rise ?? DEFAULT.rise)
  const over = (pieces ?? []).map((p) => p.height + Math.abs(Math.sin(((p.tilt ?? 0) * Math.PI) / 180)) * p.length)
  return own + Math.max(frame?.posts ?? 0, 0, ...over, ...(bars ?? []).map((b) => b.height * 1.6))
}

/**
 * Bays along one piece of roof: always even, so colors and folds that alternate meet at the next piece.
 * Counted halfway between the front and the back, where they are neither squeezed nor stretched.
 */
export function bayCount(path: PlanPath, line: RoofLine, size: number): number {
  return Math.max(2, 2 * Math.round(polylineLength(path((line.dFront + line.back) / 2)) / size / 2))
}

/** Height of the underside at a distance from the field line. */
const lineAt = (line: RoofLine, d: number) => line.heightFront + ((line.heightBack - line.heightFront) * (d - line.dFront)) / (line.back - line.dFront)

/** A place on the roof: f along the edge (0 to 1), v from the back (0) to the front (1), `up` over the underside line. */
export function placeOn(path: PlanPath, line: RoofLine, f: number, v: number, up: number): Vec3 {
  const d = line.back - (line.back - line.dFront) * v
  const [x, z] = pointAtFraction(path(d), f).point
  return [x, lineAt(line, d) + up, z]
}

/** Which color a cell gets; `side`: 0 or 1, the half of the bay it is in. */
function pickColor(surface: RoofSurface, bay: number, row: number, side: number): number {
  const count = surface.colors?.length ?? 1
  switch (surface.pick ?? 'bays') {
    case 'bays':
      return bay % count
    case 'sides':
      return (bay * 2 + side) % count
    case 'rows':
      return row % count
    case 'checker':
      return (bay + row) % count
    case 'random':
      return Math.min(count - 1, Math.floor(hash(bay, row, 5) * count))
  }
}

export interface DesignParts {
  surface: MeshData
  /** Which color of the surface each vertex has (position in surface.colors). */
  tones: Float32Array
  frame: MeshData
  edge: MeshData
}

/** A beam along a line of points, `width` wide and from `low` to `high` around the line. */
function beam(out: TriangleBuilder, points: readonly Vec3[], width: number, low: number, high: number) {
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]]
    const length = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (length < 1e-3) continue
    const side: [number, number] = [(-(b[2] - a[2]) / length) * (width / 2), ((b[0] - a[0]) / length) * (width / 2)]
    const at = (p: Vec3, s: number, y: number): Vec3 => [p[0] + side[0] * s, p[1] + y, p[2] + side[1] * s]
    const bottom: [Vec3, Vec3, Vec3, Vec3] = [at(a, -1, low), at(a, 1, low), at(b, 1, low), at(b, -1, low)]
    block(out, [...bottom, at(a, -1, high), at(a, 1, high), at(b, 1, high), at(b, -1, high)])
    // block() leaves out the face it stands on: here it is seen from the stands.
    out.quad(...bottom, [0, -1, 0])
  }
}

/** A flat triangle facing up. A corner that starts at the field line has cells with no area: left out. */
function face(out: TriangleBuilder, a: Vec3, b: Vec3, c: Vec3) {
  const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])
  const size = Math.hypot(n[0], n[1], n[2]) * (n[1] < 0 ? -1 : 1)
  if (Math.abs(size) > 1e-5) out.triangle(a, b, c, [n[0] / size, n[1] / size, n[2] / size])
}

/** The folds, shells and tents: a grid of heights. `paint` is called after each cell. */
function buildField(out: TriangleBuilder, surface: RoofSurface, line: RoofLine, path: PlanPath, bays: number, rows: number, paint: (bay: number, row: number, side: number) => void) {
  const depth = line.back - line.dFront
  const [perBay, perRow] = STEPS[surface.form]!
  // Cut again where the steps are too long to follow a bent roof; origami keeps its flat triangles.
  const cuts = (count: number, length: number) => (surface.form === 'origami' ? 1 : Math.max(1, Math.ceil(length / count / GRID_STEP)))
  let [cutAlong, cutAcross] = [cuts(bays * perBay, polylineLength(path(line.back))), cuts(rows * perRow, depth)]
  // The ridges of a pyramid are diagonals: they follow the grid only with the same cuts both ways.
  if (surface.form === 'pyramid') cutAlong = cutAcross = Math.max(cutAlong, cutAcross)
  const along = bays * perBay * cutAlong
  const across = rows * perRow * cutAcross
  const grid: Vec3[][] = []
  for (let j = 0; j <= across; j++) {
    const v = j / across
    const d = line.back - depth * v
    const points = path(d)
    const row: Vec3[] = []
    for (let i = 0; i <= along; i++) {
      const [x, z] = pointAtFraction(points, i / along).point
      row.push([x, lineAt(line, d) + surfaceHeight(surface, (i * bays) / along, v, rows), z])
    }
    grid.push(row)
  }
  const [inBay, inRow] = [along / bays, across / rows]
  for (let j = 0; j < across; j++) {
    for (let i = 0; i < along; i++) {
      const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
      // The cut between the two triangles of a cell follows the fold.
      const ridge = RIDGED.includes(surface.form) && i % inBay < inBay / 2 === j % inRow < inRow / 2
      if (ridge || (surface.form === 'origami' && (i + j) % 2 === 0)) {
        face(out, a, b, c)
        face(out, a, c, d)
      } else {
        face(out, a, b, d)
        face(out, b, c, d)
      }
      paint(Math.floor(i / inBay), Math.floor(j / inRow), i % inBay < inBay / 2 ? 0 : 1)
    }
  }
}

type Place = [number, number]

/**
 * The triangles of a facet surface over one piece of roof, and the bars between them: places (u, v).
 * Every other row is moved by half a triangle. `whole` is false for the halves at the ends of the piece
 * (the other half is on the next one, so they can not have a color of their own).
 */
export function facetGrid(bays: number, rows: number): { triangles: { corners: [Place, Place, Place]; bay: number; row: number; side: 0 | 1; whole: boolean }[]; edges: [Place, Place][] } {
  const nodes = (j: number): Place[] => {
    const us = j % 2 === 0 ? Array.from({ length: bays + 1 }, (_, i) => i) : [0, ...Array.from({ length: bays }, (_, i) => i + 0.5), bays]
    return us.map((u) => [u, j / rows])
  }
  const triangles: ReturnType<typeof facetGrid>['triangles'] = []
  const edges: [Place, Place][] = []
  // Not along the joint with the next piece: there is no bar there, only half a triangle on each side.
  const edge = (a: Place, b: Place) => {
    if (a[0] !== b[0] || (a[0] !== 0 && a[0] !== bays)) edges.push([a, b])
  }
  for (let j = 0; j <= rows; j++) {
    const row = nodes(j)
    for (let i = 1; i < row.length; i++) edge(row[i - 1], row[i])
    if (j === rows) break
    // Between two rows: one triangle for each step along either of them, the nearest step first.
    const [even, odd] = j % 2 === 0 ? [row, nodes(j + 1)] : [nodes(j + 1), row]
    let [i, k] = [0, 0]
    while (i < even.length - 1 || k < odd.length - 1) {
      const onEven = k === odd.length - 1 || (i < even.length - 1 && even[i + 1][0] <= odd[k + 1][0])
      const corners: [Place, Place, Place] = onEven ? [even[i], even[i + 1], odd[k]] : [odd[k], odd[k + 1], even[i]]
      const long = corners[1][0] - corners[0][0]
      triangles.push({ corners, bay: onEven ? i : k, row: j, side: onEven === (j % 2 === 0) ? 0 : 1, whole: long === 1 })
      if (onEven) i++
      else k++
      edge(even[i], odd[k])
    }
  }
  return { triangles, edges }
}

/** The petals: the grid follows the joints, and at each joint the higher petal ends in a small wall. */
function buildPetals(out: TriangleBuilder, surface: RoofSurface, line: RoofLine, path: PlanPath, bays: number, paint: (bay: number, row: number) => void) {
  const twist = Math.round(surface.twist ?? 0)
  const inBay = 12
  const along = bays * inBay
  const depth = line.back - line.dFront
  // With a twist a joint goes one step sideways in each row, so it always runs along the grid.
  const across = twist > 0 ? twist * inBay : Math.max(10, Math.ceil(depth / GRID_STEP))
  const ground = Array.from({ length: across + 1 }, (_, j) => {
    const d = line.back - (depth * j) / across
    const points = path(d)
    return Array.from({ length: along + 1 }, (_, i): Vec3 => {
      const [x, z] = pointAtFraction(points, i / along).point
      return [x, lineAt(line, d), z]
    })
  })
  const steps = (i: number, j: number) => (twist > 0 ? i - j : i)
  const corner = (i: number, j: number, petal: number): Vec3 => {
    const p = ground[j][i]
    return [p[0], p[1] + petalHeight(surface, steps(i, j) / inBay - petal, j / across), p[2]]
  }
  const cell = (places: [number, number][]) => {
    const petal = Math.floor(Math.min(...places.map(([i, j]) => steps(i, j))) / inBay)
    const [a, b, c] = places.map(([i, j]) => corner(i, j, petal))
    face(out, a, b, c)
    paint(petal, 0)
  }
  for (let j = 0; j < across; j++) {
    for (let i = 0; i < along; i++) {
      cell([[i, j], [i + 1, j], [i + 1, j + 1]])
      cell([[i, j], [i + 1, j + 1], [i, j + 1]])
    }
    // The walls: from the top of a petal down to the start of the next one.
    for (let i = 0; i <= along; i++) {
      const i2 = twist > 0 ? i + 1 : i
      if (steps(i, j) % inBay !== 0 || i2 > along) continue
      const petal = steps(i, j) / inBay
      const [low, low2, high, high2] = [corner(i, j, petal), corner(i2, j + 1, petal), corner(i, j, petal - 1), corner(i2, j + 1, petal - 1)]
      const run: Vec3 = [low2[0] - low[0], 0, low2[2] - low[2]]
      const size = Math.hypot(run[0], run[2])
      if (size < 1e-3) continue
      // It looks at the lower petal, which lies farther along the path.
      const normal: Vec3 = [run[2] / size, 0, -run[0] / size]
      const ahead = ground[j][Math.min(along, i + 1)]
      const behind = ground[j][Math.max(0, i - 1)]
      if (normal[0] * (ahead[0] - behind[0]) + normal[2] * (ahead[2] - behind[2]) < 0) normal.forEach((n, axis) => (normal[axis] = -n))
      for (const [a, b, c] of [[low, low2, high2], [low, high2, high]]) {
        const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])
        if (Math.hypot(n[0], n[1], n[2]) > 1e-4) out.triangle(a, b, c, normal)
      }
      paint(petal - 1, 0)
    }
  }
}

/** The surface, frame and edge of a design over one piece of roof. */
export function buildRoofDesign(design: RoofDesign, line: RoofLine, path: PlanPath): DesignParts {
  const { surface, frame: steel, edge: band } = design
  const { dFront, back, heightFront, heightBack } = line
  const depth = back - dFront
  const rows = rowCount(surface, depth)
  const bays = bayCount(path, line, surface.bay ?? DEFAULT.bay)
  const out = new TriangleBuilder()
  const tones: number[] = []
  const paint = (bay: number, row: number, side = 0) => {
    // Petals count from the piece before: every piece has an even number of bays, so -1 is the last one there.
    const count = surface.colors?.length ?? 1
    const tone = pickColor(surface, surface.pick === 'random' ? bay : bay + 2 * count, row, side)
    while (tones.length < out.positions.length / 3) tones.push(tone)
  }

  if (surface.form === 'slab') {
    const thick = surface.thickness ?? DEFAULT.thickness
    const run = Math.hypot(depth, heightFront - heightBack)
    const up: ProfilePoint = [(heightFront - heightBack) / run, depth / run]
    pathSurface(out, path, [dFront, heightFront + thick], [back, heightBack + thick], up)
    pathSurface(out, path, [dFront, heightFront], [back, heightBack], [-up[0], -up[1]])
    pathSurface(out, path, [dFront, heightFront], [dFront, heightFront + thick], [-1, 0])
    pathSurface(out, path, [back, heightBack], [back, heightBack + thick], [1, 0])
    paint(0, 0)
  } else if (surface.form === 'courses') {
    const rise = surface.rise ?? DEFAULT.rise
    for (let j = 0; j < rows; j++) {
      // Each strip lies on the line at its back and stands over the next one at its front.
      const [far, near] = [back - (depth * j) / rows, back - (depth * (j + 1)) / rows]
      const [low, high]: [ProfilePoint, ProfilePoint] = [[far, lineAt(line, far)], [near, lineAt(line, near) + rise]]
      const run = Math.hypot(far - near, high[1] - low[1])
      pathSurface(out, path, high, low, [(high[1] - low[1]) / run, (far - near) / run])
      pathSurface(out, path, [near, lineAt(line, near)], high, [-1, 0])
      paint(0, j)
    }
  } else if (surface.form === 'petal') {
    buildPetals(out, surface, line, path, bays, paint)
  } else if (surface.form === 'facet') {
    for (const { corners, bay, row, side, whole } of facetGrid(bays, rows).triangles) {
      const [a, b, c] = corners.map(([u, v]) => placeOn(path, line, u / bays, v, surfaceHeight(surface, u, v, rows)))
      face(out, a, b, c)
      paint(whole ? bay : -1, row, side)
    }
  } else if (surface.form !== 'open') {
    buildField(out, surface, line, path, bays, rows, paint)
  }

  const frame = new TriangleBuilder()
  const size = steel?.size ?? DEFAULT.thickness
  const across = (d: number) => path(d).map(([x, z]): Vec3 => [x, lineAt(line, d), z])
  // Thin surfaces always have a beam along the front edge: what hangs from the roof hangs from it.
  if (surface.form !== 'slab' && !band) beam(frame, across(dFront), size, -size / 2, size / 2)
  // Beams go a little over a flat surface, like the frames of a glass roof.
  const over = surface.form === 'slab' ? (surface.thickness ?? DEFAULT.thickness) + 0.08 : 0
  if (steel?.beams) {
    const count = bayCount(path, line, steel.beams)
    for (let k = 0; k <= count; k++) beam(frame, [0, 0.25, 0.5, 0.75, 1].map((v) => placeOn(path, line, k / count, v, 0)), size, -size, over)
  }
  if (steel?.rows) {
    const count = Math.max(1, Math.round(depth / steel.rows))
    for (let k = 1; k < count; k++) beam(frame, across(back - (depth * k) / count), size * 0.7, -size * 0.7, over * 0.9)
  }
  if (steel?.posts) {
    const top = (surface.rise ?? DEFAULT.rise) + steel.posts
    for (let k = 0; k < bays; k++) {
      for (let j = 0; j < rows; j++) {
        const [x, y, z] = placeOn(path, line, (k + 0.5) / bays, (j + 0.5) / rows, 0)
        const at = (sx: number, sz: number, up: number): Vec3 => [x + (sx * size) / 2, y + up, z + (sz * size) / 2]
        block(frame, [at(-1, -1, 0), at(1, -1, 0), at(1, 1, 0), at(-1, 1, 0), at(-1, -1, top), at(1, -1, top), at(1, 1, top), at(-1, 1, top)])
      }
    }
  }

  const edge = new TriangleBuilder()
  if (band) beam(edge, across(dFront), DEFAULT.thickness, -band.height / 2, band.height / 2)
  const built = out.build()
  return { surface: CURVED.includes(surface.form) ? moveMesh(built, (p) => p) : built, tones: new Float32Array(tones), frame: frame.build(), edge: edge.build() }
}
