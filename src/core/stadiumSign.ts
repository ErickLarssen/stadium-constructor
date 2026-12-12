// Stadium name sign (phase 17, step 4): big letters with the stadium name near the top of the
// outside wall, in the middle of the main side (west) or of all four sides. Pure functions: no
// React, no three.js. The letters themselves are a texture drawn by the scene; here only where
// the sign goes and how big it is, given the shape of the text (its width / height).
//
//   seen from outside (one side)
//   ┌───────────────────────────────────────────┐ <- top of the skin
//   │          ESTÁDIO  DO  CLUBE               │ <- SIGN_MARGIN below the top, at most SIGN_HEIGHT tall
//   │                                           │    and SIGN_MAX_WIDTH of the side wide
//   └───────────────────────────────────────────┘
//
// The sign follows the curve of the wall (a strip on the skin, not a flat board), outside the LED
// facade, the facade style and the decorative theme, so it can always be read.

import { facadeSkin, type SkinSection, skinLength, skinPoint } from './facadeSkin'
import { ledOffset } from './ledFacade'
import type { Vec3 } from './meshBuilder'
import type { SectionPlacement, StadiumSpec } from './spec'

/** Tallest letters (meters); they never take more than SIGN_HEIGHT_SHARE of the wall. */
export const SIGN_HEIGHT = 4
export const SIGN_HEIGHT_SHARE = 0.35
/** Widest sign: this share of the length of the side. */
export const SIGN_MAX_WIDTH = 0.7
/** Gap between the top of the wall and the top of the sign. */
export const SIGN_MARGIN = 1.2
/** The sign sits this far outside the LED facade. */
export const SIGN_GAP = 0.15
const STEP = 1

type SignSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'sign' | 'facade' | 'decoration'>
type Side = Extract<SectionPlacement, { kind: 'side' }>['side']
/** A side of the stadium that can carry a sign. */
export type SignSide = Side

/** The sides that get the sign. */
export function signSides(sides: NonNullable<StadiumSpec['sign']>['sides']): Side[] {
  return sides === 'main' ? ['west'] : ['west', 'north', 'east', 'south']
}

/**
 * Phase 27, step 5: the text of each side with a sign: its own free text, or the stadium name when
 * it has none (or only spaces). Sides with nothing to write are left out.
 */
export function signTexts(spec: Pick<StadiumSpec, 'sign' | 'meta'>): { side: Side; text: string }[] {
  if (!spec.sign) return []
  const name = spec.meta.stadiumName.trim()
  return signSides(spec.sign.sides)
    .map((side) => ({ side, text: (spec.sign?.texts?.[side] ?? '').trim() || name }))
    .filter((entry) => entry.text !== '')
}

/**
 * Size of the sign on a side: letters as tall as they can be, narrowed to fit the side. `tall`:
 * the picture is this many times as tall as its letters (the club crest is taller than them).
 */
export function signSize(aspect: number, sideLength: number, wallHeight: number, tall = 1): { width: number; height: number } {
  let height = Math.min(SIGN_HEIGHT, wallHeight * SIGN_HEIGHT_SHARE) * tall
  let width = height * aspect
  const widest = sideLength * SIGN_MAX_WIDTH
  if (width > widest) {
    width = widest
    height = width / aspect
  }
  return { width, height }
}

export interface SignMesh {
  positions: Float32Array
  normals: Float32Array
  /** 0..1 across the text (left to right as seen from outside) and up it. */
  uvs: Float32Array
}

/** The wall at `s`, at the height from `bottom` to `top` where it stands out the most (a wall can lean, phase 29). */
function farthest(section: SkinSection, s: number, bottom: number, top: number) {
  const base = skinPoint(section, s, bottom)
  if (!section.profile) return base
  const out = (p: typeof base) => p.position[0] * p.normal[0] + p.position[2] * p.normal[2]
  return [0.25, 0.5, 0.75, 1].map((t) => skinPoint(section, s, bottom + (top - bottom) * t)).reduce((a, b) => (out(b) > out(a) ? b : a), base)
}

function writeStrip(section: SkinSection, aspect: number, tall: number, out: { positions: number[]; normals: number[]; uvs: number[] }) {
  const length = skinLength(section)
  const { width, height } = signSize(aspect, length, section.top - section.bottom, tall)
  const top = section.top - SIGN_MARGIN
  const bottom = top - height
  if (bottom < section.bottom) return
  const s0 = (length - width) / 2
  const steps = Math.max(1, Math.ceil(width / STEP))
  const middle = skinPoint(section, length / 2, 0)
  // Seen from outside, is the skin running to the right? (viewer looks along -normal; right = view × up)
  const n = middle.normal
  const right: Vec3 = [n[2], 0, -n[0]]
  const forward = middle.along[0] * right[0] + middle.along[2] * right[2] > 0
  for (let i = 0; i < steps; i++) {
    const a = farthest(section, s0 + (i * width) / steps, bottom, top)
    const b = farthest(section, s0 + ((i + 1) * width) / steps, bottom, top)
    const ua = forward ? i / steps : 1 - i / steps
    const ub = forward ? (i + 1) / steps : 1 - (i + 1) / steps
    const corners: [Vec3, number, number][] = [
      [[a.position[0], bottom, a.position[2]], ua, 0],
      [[b.position[0], bottom, b.position[2]], ub, 0],
      [[b.position[0], top, b.position[2]], ub, 1],
      [[a.position[0], top, a.position[2]], ua, 1],
    ]
    // Wind the two triangles so they face the outward normal.
    const e1 = [corners[1][0][0] - corners[0][0][0], 0, corners[1][0][2] - corners[0][0][2]]
    const faceX = -e1[2] * 1
    const faceZ = e1[0] * 1
    const order = faceX * a.normal[0] + faceZ * a.normal[2] > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    for (const k of order) {
      const [p, u, v] = corners[k]
      out.positions.push(...p)
      out.normals.push(...a.normal)
      out.uvs.push(u, v)
    }
  }
}

/**
 * The sign: one curved strip per chosen side (empty without the sign block or with no text).
 * `only` (phase 27, step 5): just that side (each side can have a text of its own, so its own shape).
 */
export function buildStadiumSign(spec: SignSpec, aspect: number, tall = 1, only?: Side): SignMesh {
  const out = { positions: [] as number[], normals: [] as number[], uvs: [] as number[] }
  if (spec.sign && aspect > 0) {
    const sides = only ? signSides(spec.sign.sides).filter((side) => side === only) : signSides(spec.sign.sides)
    for (const section of facadeSkin(spec, ledOffset(spec) + SIGN_GAP)) {
      if (section.placement.kind === 'side' && sides.includes(section.placement.side)) writeStrip(section, aspect, tall, out)
    }
  }
  return { positions: new Float32Array(out.positions), normals: new Float32Array(out.normals), uvs: new Float32Array(out.uvs) }
}

/** Whether the main side (west) is built, so the sign has a wall to go on. */
export function hasMainWall(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): boolean {
  return facadeSkin(spec, 0).some((s) => s.placement.kind === 'side' && s.placement.side === 'west')
}

/**
 * With the club crest (phase 19): the crest goes left of the name, SIGN_CREST_SCALE times as tall
 * as the letters, then a gap of SIGN_CREST_GAP of the letters' height. The name is centered on the crest.
 */
export const SIGN_CREST_SCALE = 1.5
export const SIGN_CREST_GAP = 0.25

/**
 * Where things go on the sign picture (any unit), for a text `textWidth` wide and `textHeight`
 * tall: the whole picture (`width` × `height`), the crest square (null without one) and the center
 * of the text. `tall` = height / textHeight, for signSize.
 */
export function signPictureLayout(
  textWidth: number,
  textHeight: number,
  withCrest: boolean,
): { width: number; height: number; tall: number; crest: { x: number; y: number; size: number } | null; textX: number; textY: number } {
  if (!withCrest) return { width: textWidth, height: textHeight, tall: 1, crest: null, textX: textWidth / 2, textY: textHeight / 2 }
  const size = textHeight * SIGN_CREST_SCALE
  const crestWidth = size + textHeight * SIGN_CREST_GAP
  return {
    width: crestWidth + textWidth,
    height: size,
    tall: SIGN_CREST_SCALE,
    crest: { x: 0, y: 0, size },
    textX: crestWidth + textWidth / 2,
    textY: size / 2,
  }
}
