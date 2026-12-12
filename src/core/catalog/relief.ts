// The skin of a catalogue facade (phase 29): one mesh over the whole wall, with the profile and the
// relief (folds, facets, waves). Pure functions.

import { skinPoint } from '../facadeSkin'
import { cross, subtract, type Vec3 } from '../meshBuilder'
import { hash } from './hash'
import { runLength, runTop, type SkinRun } from './skinRun'
import type { SkinRelief } from './types'

const tri = (t: number) => 1 - Math.abs(2 * (t - Math.floor(t)) - 1)
const wave = (t: number) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t)

/**
 * How far out the relief is at `column` (folds along the wall, `count` of them around it) and `row`
 * (folds up), as a share of its depth. The same at both ends of the run, so a closed wall has no seam.
 */
export function reliefAt(form: SkinRelief['form'], column: number, row: number, count: number): number {
  switch (form) {
    case 'pleat':
      return tri(column)
    case 'curtain':
      return wave(column)
    case 'wave':
      return wave(row)
    case 'hull': {
      const t = row - Math.floor(row)
      return 1 - t
    }
    case 'dune':
      return wave(column + row * 0.5) * (0.6 + 0.4 * wave(row))
    case 'zigzag':
      return tri(column + tri(row / 2) * 0.5)
    case 'crystal': {
      // Random heights on a grid, flat triangles between them.
      const i = Math.floor(column)
      const j = Math.floor(row)
      const [x, y] = [column - i, row - j]
      const at = (a: number, b: number) => hash(((a % count) + count) % count, b, 5)
      const [p, q, r, s] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      if ((i + j) % 2 === 0) return x > y ? p + (q - p) * x + (r - q) * y : p + (r - s) * x + (s - p) * y
      return x + y < 1 ? p + (q - p) * x + (s - p) * y : r + (s - r) * (1 - x) + (q - r) * (1 - y)
    }
  }
}

/** Samples per fold: along the wall and up it. */
const STEPS: Record<SkinRelief['form'], [number, number]> = {
  pleat: [2, 0],
  curtain: [8, 0],
  wave: [0, 8],
  hull: [0, 1],
  dune: [8, 4],
  zigzag: [4, 1],
  crystal: [1, 1],
}

export interface SkinSurface {
  positions: Float32Array
  normals: Float32Array
  /** Copies of the drawing along the wall, and up it (or 0..1 over the height when stretched). */
  uvs: Float32Array
}

export interface SurfaceOptions {
  relief?: SkinRelief
  /** Meters one copy of the drawing covers, and whether it is stretched over the height. */
  tile?: number
  stretch?: boolean
  /** Size of everything (the user can change it): 1 = as designed. */
  size?: number
}

/** A closed wall holds a whole number of copies. */
const copies = (run: SkinRun, tile: number) => (run.closed ? Math.max(1, Math.round(runLength(run) / tile)) : runLength(run) / tile)

/** Number of folds of this size around a run (whole). */
export const foldCount = (run: SkinRun, size: number) => Math.max(1, Math.round(runLength(run) / size))

/** The skin over the runs. Every triangle faces out. */
export function buildSkinSurface(runs: readonly SkinRun[], options: SurfaceOptions = {}): SkinSurface {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const size = options.size ?? 1
  const { relief } = options
  const tile = (options.tile ?? 4) * size
  for (const run of runs) {
    const length = runLength(run)
    const count = relief ? foldCount(run, relief.size * size) : 1
    const rowHeight = relief ? relief.size * size : 5
    const [across, up] = relief ? STEPS[relief.form] : [0, 0]
    const out = (s: number, y: number) =>
      relief ? relief.depth * reliefAt(relief.form, (s / length) * count, (y - run.bottom) / rowHeight, count) : 0
    const at = (s: number, y: number, extra = out(s, y)): Vec3 => {
      const { position, normal } = skinPoint(run, s, y)
      return [position[0] + normal[0] * extra, y, position[2] + normal[2] * extra]
    }
    // Where the wall is cut along: the corners of the outline and the edges of the folds.
    const cuts = new Set(run.distances)
    if (across > 0) for (let i = 1; i < count * across; i++) cuts.add((i * length) / (count * across))
    if (run.profile?.form === 'wavy') for (let s = 4; s < length; s += 4) cuts.add(s)
    const columns = [...cuts].sort((a, b) => a - b).filter((s, i, all) => i === 0 || s - all[i - 1] > 1e-4)
    const turns = copies(run, tile) / length
    const write = (corners: [number, number, number?][]) => {
      const p = corners.map(([s, y, e]) => at(s, y, e))
      for (const order of [[0, 1, 2], [0, 2, 3]]) {
        const [a, b, c] = order.map((k) => p[k])
        const n = cross(subtract(b, a), subtract(c, a))
        const area = Math.hypot(...n)
        if (area < 1e-8) continue
        for (const k of order) {
          const [s, y] = corners[k]
          positions.push(...p[k])
          normals.push(n[0] / area, n[1] / area, n[2] / area)
          const top = runTop(run, (corners[0][0] + corners[1][0]) / 2)
          uvs.push(s * turns, options.stretch ? (y - run.bottom) / (top - run.bottom) : (y - run.bottom) / tile)
        }
      }
    }
    for (let i = 0; i < columns.length - 1; i++) {
      const [s0, s1] = [columns[i], columns[i + 1]]
      const top = runTop(run, (s0 + s1) / 2)
      const levels: number[] = [run.bottom]
      const step = up > 0 ? rowHeight / up : run.profile ? 5 : Infinity
      for (let k = 1; run.bottom + k * step < top - 0.01; k++) levels.push(run.bottom + k * step)
      levels.push(top)
      for (let j = 0; j < levels.length - 1; j++) {
        const [y0, y1] = [levels[j], levels[j + 1]]
        if (relief?.form === 'hull') {
          // Every strake leans out at the bottom and its lower edge shows.
          const e1 = relief.depth * (1 - Math.min(1, (y1 - y0) / step))
          write([[s0, y0, relief.depth], [s1, y0, relief.depth], [s1, y1, e1], [s0, y1, e1]])
          if (j > 0) write([[s0, y0, 0], [s1, y0, 0], [s1, y0, relief.depth], [s0, y0, relief.depth]])
        } else if (relief?.form === 'crystal' && (Math.floor(((s0 + s1) / 2 / length) * count) + j) % 2 !== 0) {
          // The other diagonal, so the facets match reliefAt.
          write([[s1, y0], [s1, y1], [s0, y1], [s0, y0]])
        } else write([[s0, y0], [s1, y0], [s1, y1], [s0, y1]])
      }
      // The gap between the top of the skin and the stand behind it.
      if (relief || run.profile) {
        const wall = (s: number): Vec3 => {
          const { position } = skinPoint({ ...run, profile: undefined }, s, top)
          return [position[0], top, position[2]]
        }
        const [a, b, c, d] = [at(s0, top), at(s1, top), wall(s1), wall(s0)]
        for (const t of [[a, b, c], [a, c, d]]) {
          const n = cross(subtract(t[1], t[0]), subtract(t[2], t[0]))
          const area = Math.hypot(...n)
          if (area < 1e-8) continue
          const order = n[1] >= 0 ? t : [t[0], t[2], t[1]]
          for (const p of order) {
            positions.push(...p)
            normals.push(0, 1, 0)
            uvs.push(0, options.stretch ? 1 : 0)
          }
        }
      }
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs) }
}
