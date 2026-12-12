// The repeated pieces of a catalogue facade (phase 29): panels, bars and bands placed on the wall.
// Each piece is one matrix of a unit shape (shapes.ts) for an InstancedMesh, plus its color.
// Pure functions: no React, no three.js.

import { cross, type Vec3 } from '../meshBuilder'
import { hash, noise } from './hash'
import { shapeTriangles } from './shapes'
import { type Frame, runLength, runTop, type SkinRun, wallFrame } from './skinRun'
import { type BandLayer, type BarLayer, type FacadeLayer, type GridLayer, MAX_PIECES, MAX_TRIANGLES, type PieceShape } from './types'

export interface LayerPieces {
  shape: PieceShape
  matrices: Float32Array
  /** Position in the color list of the layer, one per piece (a fraction = a mix of two neighbors). */
  tones: Float32Array
  /** Light or shade of each piece (1 = as it is). */
  shades: Float32Array
}

interface Writer {
  matrices: number[]
  tones: number[]
  shades: number[]
}

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** v turned by `angle` around the unit axis k. */
function rotate(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const x = cross(k, v)
  const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c)
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]
}

function write(out: Writer, frame: Frame, size: Vec3, tone: number, shade: number) {
  const { position: p, along: a, up: u, normal: n } = frame
  out.matrices.push(a[0] * size[0], a[1] * size[0], a[2] * size[0], 0, u[0] * size[1], u[1] * size[1], u[2] * size[1], 0)
  out.matrices.push(n[0] * size[2], n[1] * size[2], n[2] * size[2], 0, p[0], p[1], p[2], 1)
  out.tones.push(tone)
  out.shades.push(shade)
}

/** Which color a piece gets: column i, row j, height share h. `columns`: pieces around the wall. */
export function pickTone(layer: FacadeLayer, i: number, j: number, h: number, columns: number): number {
  const count = layer.colors.length
  if (count === 1) return 0
  const mod = (k: number) => ((k % count) + count) % count
  switch (layer.pick ?? 'cycle') {
    case 'cycle':
    case 'columns':
      return mod(i)
    case 'rows':
      return mod(j)
    case 'checker':
      return mod(i + j)
    case 'diagonal':
      return mod(Math.floor((i + j) / 2))
    case 'random':
      return Math.min(count - 1, Math.floor(hash(i, j, 11) * count))
    case 'up':
      return Math.min(1, Math.max(0, h)) * (count - 1)
    case 'patches': {
      const spots = Math.max(2, Math.round(columns / 7))
      const value = (noise((i / columns) * spots, j / 4, spots, 64, 3) - 0.2) / 0.6
      return Math.min(count - 1, Math.max(0, Math.floor(value * count)))
    }
  }
}

const shadeOf = (layer: FacadeLayer, i: number, j: number) => 1 + (hash(i, j, 23) - 0.5) * 2 * (layer.variation ?? 0)

/** Whole number of parts of about `size`; on a closed wall it is always even, so alternating pieces meet. */
function parts(run: SkinRun, size: number): number {
  const count = Math.max(1, Math.round(runLength(run) / size))
  return run.closed && count % 2 === 1 ? count + 1 : count
}

function writeGrid(layer: GridLayer, run: SkinRun, size: number, out: Writer) {
  const columns = parts(run, layer.width * size)
  const w = runLength(run) / columns
  const [fillX, fillY] = layer.fill ?? [0.96, 0.96]
  const wall = run.top - run.bottom
  const from = run.bottom + wall * (layer.from ?? 0)
  const to = run.bottom + wall * (layer.to ?? 1)
  // Pieces as tall as the wall are cut in storeys when the wall is curved or they twist.
  const tall = layer.height === undefined
  const rows = tall ? (run.profile || layer.twist ? 6 : 1) : Math.max(1, Math.round((to - from) / (layer.height! * size)))
  const h = (to - from) / rows
  for (let j = 0; j < rows; j++) {
    const y = from + (j + 0.5) * h
    const shift = j % 2 === 1 ? (layer.shift ?? 0) : 0
    for (let i = 0; i < columns; i++) {
      let s = (i + 0.5 + shift) * w
      if (s >= runLength(run)) {
        if (!run.closed) continue
        s -= runLength(run)
      }
      if (layer.density !== undefined && hash(i, j, 31) > layer.density) continue
      const top = Math.min(to, runTop(run, s))
      // On a lower section the last row is cut to its top; a slice thinner than a third is left out.
      let cut = h
      let middle = y
      if (y + h / 2 > top + 0.01) {
        cut = top - (y - h / 2)
        if (cut < h * (tall ? 0.02 : 0.34)) continue
        middle = y - h / 2 + cut / 2
      }
      let frame = wallFrame(run, s, middle)
      const turn = radians((layer.turn ?? 0) + (layer.twist ?? 0) * ((middle - run.bottom) / wall))
      if (turn) frame = { ...frame, along: rotate(frame.along, frame.up, turn), normal: rotate(frame.normal, frame.up, turn) }
      if (layer.roll) {
        const roll = radians(layer.roll)
        frame = { ...frame, along: rotate(frame.along, frame.normal, roll), up: rotate(frame.up, frame.normal, roll) }
      }
      if (layer.tilt) {
        // Around the wall line, moved out so the piece does not enter the wall.
        const tilt = radians(layer.tilt)
        const lift = (Math.abs(Math.sin(tilt)) * cut * fillY) / 2
        const { normal, position } = frame
        frame = {
          ...frame,
          up: rotate(frame.up, frame.along, tilt),
          normal: rotate(normal, frame.along, tilt),
          position: [position[0] + normal[0] * lift, position[1] + normal[1] * lift, position[2] + normal[2] * lift],
        }
      }
      const scale = 1 - (layer.jitter ?? 0) * hash(i, j, 41)
      write(out, frame, [w * fillX * scale, tall ? cut : cut * fillY * scale, layer.depth], pickTone(layer, i, j, (middle - run.bottom) / wall, columns), shadeOf(layer, i, j))
    }
  }
}

interface BarLook {
  width: number
  depth: number
  /** How far off the wall it starts. */
  lift: number
  tone: number
  shade: number
}

/**
 * A bar over the wall from (s0, y0) to (s1, y1), in pieces that follow its curve. The part above
 * the wall is left out, and on an open wall the parts past its ends too.
 */
function writeBar(run: SkinRun, s0: number, y0: number, s1: number, y1: number, look: BarLook, out: Writer) {
  const length = runLength(run)
  const straight = run.normals.length === 1 && !run.profile
  const steps = straight ? 1 : Math.max(1, Math.ceil(Math.max(Math.abs(s1 - s0) / 4, run.profile ? Math.abs(y1 - y0) / 6 : 0)))
  const wrap = (s: number) => (run.closed ? ((s % length) + length) % length : Math.min(length, Math.max(0, s)))
  type End = { s: number; y: number }
  const at = (t: number): End => ({ s: s0 + (s1 - s0) * t, y: y0 + (y1 - y0) * t })
  for (let k = 0; k < steps; k++) {
    let a = at(k / steps)
    let b = at((k + 1) / steps)
    if (!run.closed) {
      if (Math.max(a.s, b.s) < 0.01 || Math.min(a.s, b.s) > length - 0.01) continue
      const clip = (p: End, q: End): End => {
        const s = wrap(p.s)
        return s === p.s ? p : { s, y: p.y + ((q.y - p.y) * (s - p.s)) / (q.s - p.s) }
      }
      ;[a, b] = [clip(a, b), clip(b, a)]
    }
    const top = runTop(run, wrap((a.s + b.s) / 2))
    if (Math.min(a.y, b.y) >= top - 0.05) continue
    const lower = (p: End, q: End): End => (p.y > top ? { s: p.s + ((q.s - p.s) * (p.y - top)) / (p.y - q.y), y: top } : p)
    ;[a, b] = [lower(a, b), lower(b, a)]
    const p = wallFrame(run, wrap(a.s), a.y).position
    const q = wallFrame(run, wrap(b.s), b.y).position
    const middle = wallFrame(run, wrap((a.s + b.s) / 2), (a.y + b.y) / 2)
    const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
    const size = Math.hypot(...d)
    if (size < 0.01) continue
    const along: Vec3 = [d[0] / size, d[1] / size, d[2] / size]
    const up = cross(middle.normal, along)
    const u = Math.hypot(...up)
    for (let i = 0; i < 3; i++) up[i] /= u
    const normal = cross(along, up)
    const position = [0, 1, 2].map((i) => (p[i] + q[i]) / 2 + normal[i] * look.lift) as Vec3
    // A little longer than the step, so the pieces overlap where they turn.
    write(out, { position, along, up, normal }, [size + look.width * 0.35, look.width, look.depth], look.tone, look.shade)
  }
}

function writeBars(layer: BarLayer, run: SkinRun, size: number, out: Writer) {
  const { bottom, top } = run
  const wall = top - bottom
  const length = runLength(run)
  const count = parts(run, layer.spacing * size)
  const gap = length / count
  const w = layer.width * size
  const d = layer.depth
  /** One bar; i and j choose its color. */
  const put = (i: number, j: number, [s0, y0]: [number, number], [s1, y1]: [number, number], width = w, lift = 0, depth = d) =>
    writeBar(run, s0, y0, s1, y1, { width, depth, lift, tone: pickTone(layer, i, j, ((y0 + y1) / 2 - bottom) / wall, count), shade: shadeOf(layer, i, j) }, out)
  switch (layer.layout) {
    case 'vertical':
      for (let i = 0; i < count; i++) {
        const s = (i + 0.5 + (hash(i, 0, 51) - 0.5) * (layer.jitter ?? 0)) * gap
        put(i, 0, [s, bottom], [s, top])
      }
      return
    case 'diamond':
    case 'ropes': {
      // Diamond: bars at 55°. Ropes: steep pairs that cross on the way up.
      const across = layer.layout === 'diamond' ? wall / Math.tan(radians(55)) : gap * 3
      const start = run.closed ? 0 : -Math.ceil(across / gap)
      for (let i = start; i < count; i++) {
        put(i, 0, [i * gap, bottom], [i * gap + across, top])
        put(i, 1, [i * gap + across, bottom], [i * gap, top], w, d)
      }
      return
    }
    case 'nest':
      for (let i = 0; i < count; i++) {
        // Three families of random bars, one over the other, wide and narrow.
        for (let j = 0; j < 3; j++) {
          const s = (i + hash(i, j, 61)) * gap
          const lean = (hash(i, j, 62) - 0.5) * 2 * wall * (0.5 + j * 0.45)
          put(i, j, [s, bottom], [s + lean, top], w * (0.6 + 0.8 * hash(i, j, 63)), (d * j) / 2)
        }
        if (i % 2 === 0) {
          const y = bottom + wall * (0.15 + 0.7 * hash(i, 7, 64))
          const y1 = Math.max(bottom, y + (hash(i, 8, 65) - 0.5) * wall * 0.5)
          put(i, 3, [i * gap, y], [i * gap + gap * 5, y1], w * 0.7, d / 2)
        }
      }
      return
    case 'weave': {
      const rows = Math.max(1, Math.round(wall / gap))
      const h = wall / rows
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < rows; j++) {
          // One direction passes over the other, and they change places at every crossing.
          const over = (i + j) % 2 === 0
          const [s, y] = [(i + 0.5) * gap, bottom + (j + 0.5) * h]
          put(0, 0, [s, y - h / 2], [s, y + h / 2], w, over ? d : 0)
          put(1, 0, [s - gap / 2, y], [s + gap / 2, y], w, over ? 0 : d)
        }
      }
      return
    }
    case 'branches':
      for (let i = 0; i < count; i++) {
        const s = (i + 0.5) * gap
        const fork = bottom + wall * (0.3 + 0.12 * hash(i, 0, 71))
        put(i, 0, [s, bottom], [s, fork], w * 1.6)
        for (const side of [-1, 1]) {
          const s1 = s + side * gap * 0.24
          const y1 = bottom + wall * (0.62 + 0.1 * hash(i, side + 2, 72))
          put(i, 1, [s, fork], [s1, y1], w * 1.15)
          for (const twig of [-1, 1]) {
            const s2 = s1 + twig * gap * 0.14
            const half: [number, number] = [(s1 + s2) / 2, (y1 + top) / 2]
            put(i, 2, [s1, y1], [s2, top], w * 0.7)
            put(i, 2, half, [half[0] - twig * gap * 0.16, top], w * 0.5)
          }
        }
      }
      return
    case 'web': {
      // Webs of 8 rays and 4 rings, side by side.
      const rows = Math.max(1, Math.round(wall / gap))
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < rows; j++) {
          const [cs, cy] = [(i + 0.5) * gap, bottom + ((j + 0.5) * wall) / rows]
          const p = (k: number, r: number): [number, number] => {
            const a = (k * Math.PI) / 4 + 0.2
            return [cs + (Math.cos(a) * r * gap) / 2, cy + (Math.sin(a) * r * wall) / rows / 2]
          }
          for (let k = 0; k < 8; k++) {
            put(0, 0, [cs, cy], p(k, 1))
            for (const r of [0.3, 0.55, 0.8, 1]) put(1, 0, p(k, r), p(k + 1, r), w * 0.6, 0, d * 0.5)
          }
        }
      }
      return
    }
    case 'vee':
      for (let i = 0; i < count; i++) {
        const s = (i + 0.5) * gap
        for (const side of [-1, 1]) put(i, 0, [s, bottom], [s + side * gap * 0.45, top])
      }
      return
    case 'frames': {
      const storeys = Math.max(1, Math.round(wall / (gap * 0.8)))
      for (let i = 0; i < count; i++) {
        put(0, 0, [i * gap, bottom], [i * gap, top], w, d * 0.5)
        for (let j = 1; j <= storeys; j++) {
          const y = bottom + (j * wall) / storeys - w / 2
          put(1, 0, [i * gap, y], [(i + 1) * gap, y])
        }
      }
      if (!run.closed) put(0, 0, [length - w / 2, bottom], [length - w / 2, top], w, d * 0.5)
      return
    }
  }
}

/** Leans the pieces written since `from` around their own length, keeping them outside the wall. */
function tiltSince(out: Writer, from: number, angle: number) {
  const m = out.matrices
  for (let k = from; k < out.tones.length; k++) {
    const o = k * 16
    const get = (c: number): Vec3 => [m[o + c], m[o + c + 1], m[o + c + 2]]
    const [x, y, z] = [get(0), get(4), get(8)]
    const size = Math.hypot(...x)
    const axis: Vec3 = [x[0] / size, x[1] / size, x[2] / size]
    const lift = (Math.abs(Math.sin(angle)) * Math.hypot(...y)) / 2 / Math.hypot(...z)
    rotate(y, axis, angle).forEach((value, i) => (m[o + 4 + i] = value))
    rotate(z, axis, angle).forEach((value, i) => (m[o + 8 + i] = value))
    for (let i = 0; i < 3; i++) m[o + 12 + i] += z[i] * lift
  }
}

function writeBands(layer: BandLayer, run: SkinRun, size: number, out: Writer) {
  const length = runLength(run)
  const { bottom, top } = run
  const h = layer.height * size
  const rise = layer.rise ?? 0
  const waves = layer.waves ?? 0
  // Where the bands bend: the corners of the outline, and points along the waves.
  const cuts = new Set(run.distances)
  if (waves > 0 || layer.spiral || run.profile?.form === 'wavy') {
    const n = Math.ceil(length / 5)
    for (let k = 1; k < n; k++) cuts.add((k * length) / n)
  }
  const stops = [...cuts].sort((a, b) => a - b).filter((s, i, all) => i === 0 || s - all[i - 1] > 0.05)
  const count = Math.max(1, Math.round((top - bottom) / (layer.spacing * size)))
  const step = (top - bottom) / count
  const height = (s: number, j: number) => bottom + (j + 0.5 + (layer.spiral ? s / length : 0)) * step + rise * Math.sin((2 * Math.PI * waves * s) / length)
  const extra = Math.ceil(rise / step) + (layer.spiral ? 1 : 0)
  for (let j = -extra; j < count + extra; j++) {
    for (let k = 0; k < stops.length - 1; k++) {
      const [s0, s1] = [stops[k], stops[k + 1]]
      const [y0, y1] = [height(s0, j), height(s1, j)]
      const middle = (y0 + y1) / 2
      if (middle - h / 2 < bottom - 0.05 || middle + h / 2 > runTop(run, (s0 + s1) / 2) + 0.05) continue
      const before = out.tones.length
      const tone = pickTone(layer, j, j, (middle - bottom) / (top - bottom), count)
      writeBar(run, s0, y0, s1, y1, { width: h, depth: layer.depth, lift: 0, tone, shade: shadeOf(layer, j, 0) }, out)
      if (layer.tilt) tiltSince(out, before, radians(layer.tilt))
    }
  }
}

/** The shape a layer repeats. */
export const layerShape = (layer: FacadeLayer): PieceShape => (layer.kind === 'grid' ? layer.shape : 'box')

/**
 * The pieces of a layer over the whole wall. Past the limit of pieces or triangles the pieces grow
 * (a huge stadium gets bigger panels instead of a slow scene). `share`: part of the limit it can use.
 */
export function buildLayer(layer: FacadeLayer, runs: readonly SkinRun[], size = 1, share = 1): LayerPieces {
  const shape = layerShape(layer)
  const limit = share * Math.min(MAX_PIECES, MAX_TRIANGLES / shapeTriangles(shape))
  let scale = size
  for (;;) {
    const out: Writer = { matrices: [], tones: [], shades: [] }
    for (const run of runs) {
      if (layer.kind === 'grid') writeGrid(layer, run, scale, out)
      else if (layer.kind === 'bars') writeBars(layer, run, scale, out)
      else writeBands(layer, run, scale, out)
    }
    if (out.tones.length <= limit || scale > 64) {
      return { shape, matrices: new Float32Array(out.matrices), tones: new Float32Array(out.tones), shades: new Float32Array(out.shades) }
    }
    scale *= Math.max(1.08, Math.sqrt(out.tones.length / limit))
  }
}
