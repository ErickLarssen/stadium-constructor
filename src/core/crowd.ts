// The crowd of the photo mode (phase 22, step 3): a simple fan (body and head) sitting on part of
// the seats. Which seats are taken and the color of each shirt come from a seeded random sequence
// (seeded by the section), so the same stadium always gives the same photo. Pure functions: no
// React, no three.js.
//
//   seen from the side (the seat faces -Z, the field)
//        ▄▄   <- head (skin)
//       ████  <- body (shirt), leaning on the backrest
//       ████▌ <- seat

import { block, type MeshData, TriangleBuilder } from './meshBuilder'
import { randomSequence } from './landscape'
import { MATRIX_SIZE } from './seatLayout'
import { hashText } from './seatPattern'

export type CrowdLevel = 'empty' | 'half' | 'full'

/** Share of the seats taken at each level. A full stadium still has a few empty seats. */
export const CROWD_SHARE: Record<CrowdLevel, number> = { empty: 0, half: 0.5, full: 0.94 }

/** Shirts: mostly the club colors (primary, then secondary), and some of other colors. */
export const PRIMARY_SHIRTS = 0.62
export const SECONDARY_SHIRTS = 0.2
export const OTHER_SHIRTS = ['#2b2f36', '#e8e6e1', '#7a8794', '#3d5f8a', '#8a3b34'] as const
export const SKIN_TONES = ['#f1c9a5', '#d9a47c', '#b57a52', '#8a5636', '#5e3a24'] as const

export interface Crowd {
  /** One matrix per fan (the matrix of the seat they sit on), MATRIX_SIZE numbers each. */
  matrices: Float32Array
  /** Shirt and skin color of each fan, r g b from 0 to 1. */
  shirts: Float32Array
  skins: Float32Array
}

const rgb = (hex: string): [number, number, number] => [0, 1, 2].map((i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255) as [number, number, number]

/**
 * The fans on a list of seat matrices: each seat is taken with the chance of `level`.
 * `seed` (e.g. the section id) keeps the choice the same from one visit to the next.
 */
export function crowdOnSeats(seats: Float32Array, level: CrowdLevel, seed: string, colors: { primary: string; secondary: string }): Crowd {
  const share = CROWD_SHARE[level]
  const count = seats.length / MATRIX_SIZE
  const random = randomSequence(hashText(seed))
  const taken: number[] = []
  for (let i = 0; i < count; i++) if (random() < share) taken.push(i)
  const matrices = new Float32Array(taken.length * MATRIX_SIZE)
  const shirts = new Float32Array(taken.length * 3)
  const skins = new Float32Array(taken.length * 3)
  const primary = rgb(colors.primary)
  const secondary = rgb(colors.secondary)
  taken.forEach((seat, k) => {
    matrices.set(seats.subarray(seat * MATRIX_SIZE, (seat + 1) * MATRIX_SIZE), k * MATRIX_SIZE)
    const pick = random()
    const shirt =
      pick < PRIMARY_SHIRTS ? primary : pick < PRIMARY_SHIRTS + SECONDARY_SHIRTS ? secondary : rgb(OTHER_SHIRTS[Math.floor(random() * OTHER_SHIRTS.length)])
    shirts.set(shirt, k * 3)
    skins.set(rgb(SKIN_TONES[Math.floor(random() * SKIN_TONES.length)]), k * 3)
  })
  return { matrices, shirts, skins }
}

/**
 * The crowd without the fan on one seat (the "câmera sentada" sits there, phase 24): the fan whose
 * matrix has the same position as `seat` (x, y, z in the same frame as the matrices) is removed.
 */
export function crowdWithoutSeat(crowd: Crowd, seat: readonly [number, number, number]): Crowd {
  const count = crowd.matrices.length / MATRIX_SIZE
  for (let k = 0; k < count; k++) {
    const at = k * MATRIX_SIZE
    const same =
      Math.abs(crowd.matrices[at + 12] - seat[0]) < 1e-4 &&
      Math.abs(crowd.matrices[at + 13] - seat[1]) < 1e-4 &&
      Math.abs(crowd.matrices[at + 14] - seat[2]) < 1e-4
    if (!same) continue
    const cut = (values: Float32Array, size: number) => {
      const out = new Float32Array(values.length - size)
      out.set(values.subarray(0, k * size))
      out.set(values.subarray((k + 1) * size), k * size)
      return out
    }
    return { matrices: cut(crowd.matrices, MATRIX_SIZE), shirts: cut(crowd.shirts, 3), skins: cut(crowd.skins, 3) }
  }
  return crowd
}

/** A box without its bottom face (it sits on the seat or on the body): 10 triangles. */
function box(out: TriangleBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  block(out, [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
    [x0, y1, z0],
    [x1, y1, z0],
    [x1, y1, z1],
    [x0, y1, z1],
  ])
}

/** Top of the body and of the head, in the seat frame (the seat top is at 0.42 m). */
export const BODY_TOP = 0.98
export const HEAD_TOP = 1.22

/**
 * The body of a fan (shirt color): only the trunk. The thighs were left out (phase 22): the row in
 * front hides them, and without them the crowd costs a third fewer triangles.
 */
export function buildFanBody(): MeshData {
  const out = new TriangleBuilder()
  box(out, -0.18, 0.18, 0.42, BODY_TOP, -0.06, 0.14)
  return out.build()
}

/** The head of a fan (skin color). */
export function buildFanHead(): MeshData {
  const out = new TriangleBuilder()
  box(out, -0.1, 0.1, BODY_TOP + 0.02, HEAD_TOP, -0.05, 0.13)
  return out.build()
}
