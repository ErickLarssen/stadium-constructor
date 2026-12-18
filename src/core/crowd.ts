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
/** Skin tones from light to dark (phase 37: eight, in place of five; a look). */
export const SKIN_TONES = ['#f3d2b3', '#eac09a', '#d9a47c', '#c68c62', '#b0744b', '#8f5a37', '#6e4329', '#4f2f1d'] as const

/**
 * Phase 37, step 3: every fan a little different. Sitting height (seat to top of the head) and
 * shoulder breadth of adults, mean and spread, women and men: REFERENCIAS.md §1, "Corpo sentado"
 * (ANSUR II, 2012): 0.857 / 0.918 m (±0.035 / ±0.036) and 0.450 / 0.509 m (±0.029 / ±0.033).
 */
export const SITTING_HEIGHT = { women: { mean: 0.857, spread: 0.035 }, men: { mean: 0.918, spread: 0.036 } }
export const SHOULDERS = { women: { mean: 0.45, spread: 0.029 }, men: { mean: 0.509, spread: 0.033 } }
/** Leaning back on the backrest, a fan sits a little lower than measured upright (a look). */
export const SLUMP = 0.9
/** Spreads are cut at 1.65 of them (about the 5th and the 95th percentile). */
const PERCENTILE_5_95 = 1.65

/** Hair: none (bald), short, long (down to the neck), or a cap (a little brim toward the field). */
export type HairStyle = 'bald' | 'short' | 'long' | 'cap'
export const HAIR_STYLES: readonly HairStyle[] = ['bald', 'short', 'long', 'cap']
/** Share of each style, men and women (a look). */
const HAIR_SHARE: Record<'women' | 'men', Record<HairStyle, number>> = {
  women: { bald: 0, short: 0.3, long: 0.58, cap: 0.12 },
  men: { bald: 0.15, short: 0.65, long: 0.06, cap: 0.14 },
}
/** Hair colors: black, dark and light brown, blond, auburn, grey (a look). */
export const HAIR_COLORS = ['#1b1612', '#2e2018', '#4a3222', '#8b6a43', '#c9a46a', '#7a3b22', '#9c9a96'] as const
/** Caps: mostly in the club colors (a look). */
const CLUB_CAPS = 0.7

export interface Crowd {
  /** One matrix per fan (the matrix of the seat they sit on), MATRIX_SIZE numbers each. */
  matrices: Float32Array
  /** Shirt and skin color of each fan, r g b from 0 to 1. */
  shirts: Float32Array
  skins: Float32Array
  /** Phase 37: the matrix of each body (wider or narrower, taller or shorter) and of each head (on top of it). */
  bodies: Float32Array
  heads: Float32Array
  /** The hair style of each fan (index in HAIR_STYLES) and the color of the hair or the cap. */
  hair: Uint8Array
  hairColors: Float32Array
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
  // A second sequence for the looks (phase 37), so who sits where and the shirts stay as they were.
  const looks = randomSequence(hashText(seed + ':looks'))
  const normal = () => {
    // A bell-shaped number (sum of three), cut at the 5th and 95th percentile.
    const z = ((looks() + looks() + looks() - 1.5) / 0.5)
    return Math.max(-PERCENTILE_5_95, Math.min(PERCENTILE_5_95, z))
  }
  const taken: number[] = []
  for (let i = 0; i < count; i++) if (random() < share) taken.push(i)
  const matrices = new Float32Array(taken.length * MATRIX_SIZE)
  const shirts = new Float32Array(taken.length * 3)
  const skins = new Float32Array(taken.length * 3)
  const bodies = new Float32Array(taken.length * MATRIX_SIZE)
  const heads = new Float32Array(taken.length * MATRIX_SIZE)
  const hair = new Uint8Array(taken.length)
  const hairColors = new Float32Array(taken.length * 3)
  const primary = rgb(colors.primary)
  const secondary = rgb(colors.secondary)
  taken.forEach((seat, k) => {
    matrices.set(seats.subarray(seat * MATRIX_SIZE, (seat + 1) * MATRIX_SIZE), k * MATRIX_SIZE)
    const pick = random()
    const shirt =
      pick < PRIMARY_SHIRTS ? primary : pick < PRIMARY_SHIRTS + SECONDARY_SHIRTS ? secondary : rgb(OTHER_SHIRTS[Math.floor(random() * OTHER_SHIRTS.length)])
    shirts.set(shirt, k * 3)
    skins.set(rgb(SKIN_TONES[Math.floor(random() * SKIN_TONES.length)]), k * 3)
    // The looks: who they are, how tall sitting and how wide, the hair.
    const who = looks() < 0.5 ? 'women' : 'men'
    const height = SITTING_HEIGHT[who].mean + normal() * SITTING_HEIGHT[who].spread
    const breadth = SHOULDERS[who].mean + normal() * SHOULDERS[who].spread
    const look = fanLook(height, breadth, 0.95 + looks() * 0.1)
    const seatMatrix = seats.subarray(seat0(seat), seat0(seat) + MATRIX_SIZE)
    bodies.set(scaled(seatMatrix, look.body), k * MATRIX_SIZE)
    heads.set(scaled(seatMatrix, look.head), k * MATRIX_SIZE)
    const roll = looks()
    let style = 0
    for (let s = 0, sum = 0; s < HAIR_STYLES.length; s++) {
      sum += HAIR_SHARE[who][HAIR_STYLES[s]]
      if (roll < sum) {
        style = s
        break
      }
    }
    hair[k] = style
    const capColor = looks() < CLUB_CAPS ? (looks() < 0.6 ? primary : secondary) : rgb(OTHER_SHIRTS[Math.floor(looks() * OTHER_SHIRTS.length)])
    const hairColor = rgb(HAIR_COLORS[Math.floor(looks() * HAIR_COLORS.length)])
    hairColors.set(HAIR_STYLES[style] === 'cap' ? capColor : hairColor, k * 3)
  })
  return { matrices, shirts, skins, bodies, heads, hair, hairColors }
}

const seat0 = (seat: number) => seat * MATRIX_SIZE

/** A change of size of a body or a head in the seat frame: scale about a height (pivot), then move up. */
export interface LocalScale {
  x: number
  y: number
  z: number
  pivot: number
  up: number
}

/**
 * How one fan looks: the body scaled from the top of the seat to reach the sitting height (leaning
 * back: SLUMP) and as wide as the shoulders; the head moved up with it, `head` times its size.
 */
export function fanLook(sittingHeight: number, shoulders: number, head: number): { body: LocalScale; head: LocalScale } {
  const top = SEAT_TOP + sittingHeight * SLUMP
  // The head keeps its size (times `head`); the body takes the rest of the height.
  const headSize = (HEAD_TOP - BODY_TOP - 0.02) * head
  const bodyTop = top - headSize - 0.02
  const y = (bodyTop - SEAT_TOP) / (BODY_TOP - SEAT_TOP)
  // The model is a trunk without arms; it is as wide as the mean shoulders of everybody (a look).
  const x = shoulders / MEAN_SHOULDERS
  return {
    body: { x, y, z: 1 + (x - 1) * 0.5, pivot: SEAT_TOP, up: 0 },
    head: { x: head, y: head, z: head, pivot: BODY_TOP + 0.02, up: bodyTop - BODY_TOP },
  }
}

/** The seat matrix times a local scale (column-major 4×4). */
export function scaled(seat: ArrayLike<number>, s: LocalScale): number[] {
  const out = Array.from(seat)
  for (let r = 0; r < 4; r++) {
    out[r] = seat[r] * s.x
    out[4 + r] = seat[4 + r] * s.y
    out[8 + r] = seat[8 + r] * s.z
    out[12 + r] = seat[12 + r] + seat[4 + r] * (s.pivot * (1 - s.y) + s.up)
  }
  return out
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
    const hair = new Uint8Array(crowd.hair.length - 1)
    hair.set(crowd.hair.subarray(0, k))
    hair.set(crowd.hair.subarray(k + 1), k)
    return {
      matrices: cut(crowd.matrices, MATRIX_SIZE),
      shirts: cut(crowd.shirts, 3),
      skins: cut(crowd.skins, 3),
      bodies: cut(crowd.bodies, MATRIX_SIZE),
      heads: cut(crowd.heads, MATRIX_SIZE),
      hair,
      hairColors: cut(crowd.hairColors, 3),
    }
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
export const SEAT_TOP = 0.42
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

/** The mean shoulders of women and men together: the width of the body model stands for it. */
const MEAN_SHOULDERS = (SHOULDERS.women.mean + SHOULDERS.men.mean) / 2

/**
 * The hair of one style (bald: nothing), on the head model: a slab on top and down the back, longer
 * for long hair; a cap: a crown over the top and a brim toward the field (-Z). 10 or 20 triangles.
 */
export function buildHair(style: HairStyle): MeshData {
  const out = new TriangleBuilder()
  const [x0, x1, z0, z1] = [-0.105, 0.105, -0.055, 0.135]
  const base = BODY_TOP + 0.02
  if (style === 'short') {
    box(out, x0, x1, HEAD_TOP - 0.06, HEAD_TOP + 0.03, z0 + 0.03, z1 + 0.01)
  } else if (style === 'long') {
    box(out, x0 - 0.01, x1 + 0.01, base - 0.07, HEAD_TOP + 0.03, z0 + 0.08, z1 + 0.025)
  } else if (style === 'cap') {
    box(out, x0, x1, HEAD_TOP - 0.05, HEAD_TOP + 0.04, z0, z1 + 0.01)
    box(out, -0.085, 0.085, HEAD_TOP - 0.05, HEAD_TOP - 0.03, z0 - 0.08, z0)
  }
  return out.build()
}

/** The fans of one hair style: their head matrices and hair colors (for one InstancedMesh). */
export function hairGroup(crowd: Crowd, style: HairStyle): { matrices: Float32Array; colors: Float32Array } {
  const index = HAIR_STYLES.indexOf(style)
  const picked: number[] = []
  crowd.hair.forEach((s, k) => {
    if (s === index) picked.push(k)
  })
  const matrices = new Float32Array(picked.length * MATRIX_SIZE)
  const colors = new Float32Array(picked.length * 3)
  picked.forEach((k, i) => {
    matrices.set(crowd.heads.subarray(k * MATRIX_SIZE, (k + 1) * MATRIX_SIZE), i * MATRIX_SIZE)
    colors.set(crowd.hairColors.subarray(k * 3, k * 3 + 3), i * 3)
  })
  return { matrices, colors }
}

/**
 * Phase 37, step 4: the fans near the camera in photo mode get a finer model, added to the simple one:
 * arms (sleeves in the shirt color; forearms resting forward and hands in the skin color), a neck, a nose
 * and the eyes. Up to DETAIL_COUNT fans of a stand within DETAIL_RADIUS of the camera, chosen again when
 * the camera stops (a look: about the fans whose faces show in a photo).
 */
export const DETAIL_RADIUS = 30
export const DETAIL_COUNT = 800

/** Sleeves (upper arms), hands (forearms and hands), neck (with the nose), eyes. */
export type FanDetailPart = 'sleeves' | 'hands' | 'neck' | 'eyes'
/** Which matrix list each part follows (the body or the head) and which color list (shirt, skin or none). */
export const DETAIL_PARTS: Record<FanDetailPart, { frame: 'bodies' | 'heads'; color: 'shirts' | 'skins' | null }> = {
  sleeves: { frame: 'bodies', color: 'shirts' },
  hands: { frame: 'bodies', color: 'skins' },
  neck: { frame: 'heads', color: 'skins' },
  eyes: { frame: 'heads', color: null },
}

/** The pieces of the finer model, in the seat frame (front = -Z, toward the field), before the fan's own scale. */
export function buildFanDetail(part: FanDetailPart): MeshData {
  const out = new TriangleBuilder()
  // The trunk is 0.36 wide (x ±0.18); arms just outside it, 0.065 thick (a look).
  const [inner, outer] = [0.18, 0.245]
  for (const side of [-1, 1]) {
    const [a, b] = [Math.min(side * inner, side * outer), Math.max(side * inner, side * outer)]
    if (part === 'sleeves') {
      // Upper arm from the shoulder down to the elbow, by the side of the trunk.
      box(out, a, b, 0.66, BODY_TOP - 0.04, -0.03, 0.09)
    } else if (part === 'hands') {
      // Forearm resting forward over the thighs, then the hand.
      box(out, a, b, 0.6, 0.67, -0.3, 0.06)
    } else if (part === 'eyes') {
      const [e0, e1] = [Math.min(side * 0.03, side * 0.065), Math.max(side * 0.03, side * 0.065)]
      box(out, e0, e1, HEAD_TOP - 0.1, HEAD_TOP - 0.075, -0.056, -0.05)
    }
  }
  if (part === 'neck') {
    // The neck, and the nose: a small block on the front of the face (both in the skin color).
    box(out, -0.05, 0.05, BODY_TOP - 0.02, BODY_TOP + 0.04, -0.01, 0.09)
    box(out, -0.016, 0.016, HEAD_TOP - 0.15, HEAD_TOP - 0.1, -0.08, -0.05)
  }
  return out.build()
}

/** The indices of the fans within `radius` of `point` (frame of the matrices), nearest first, at most `count`. */
export function fansNear(crowd: Crowd, point: readonly [number, number, number], radius = DETAIL_RADIUS, count = DETAIL_COUNT): number[] {
  const n = crowd.heads.length / MATRIX_SIZE
  const near: [number, number][] = []
  const r2 = radius * radius
  for (let k = 0; k < n; k++) {
    const at = k * MATRIX_SIZE
    const d2 = (crowd.heads[at + 12] - point[0]) ** 2 + (crowd.heads[at + 13] - point[1]) ** 2 + (crowd.heads[at + 14] - point[2]) ** 2
    if (d2 <= r2) near.push([d2, k])
  }
  near.sort((p, q) => p[0] - q[0])
  return near.slice(0, count).map(([, k]) => k)
}

/** The matrices and colors of one detail part for the chosen fans (one InstancedMesh). */
export function detailGroup(crowd: Crowd, fans: readonly number[], part: FanDetailPart): { matrices: Float32Array; colors: Float32Array | null } {
  const { frame, color } = DETAIL_PARTS[part]
  const matrices = new Float32Array(fans.length * MATRIX_SIZE)
  const colors = color ? new Float32Array(fans.length * 3) : null
  fans.forEach((k, i) => {
    matrices.set(crowd[frame].subarray(k * MATRIX_SIZE, (k + 1) * MATRIX_SIZE), i * MATRIX_SIZE)
    if (colors && color) colors.set(crowd[color].subarray(k * 3, k * 3 + 3), i * 3)
  })
  return { matrices, colors }
}
