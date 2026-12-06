// The four corner flags (phase 19). Pure functions: no React, no three.js.
//
// IFAB Law 1: a flag post at least 1.5 m high, with a non-pointed top, at each corner. Here the
// post stands right on the corner and the small flag hangs from its top, pointing out of the
// field along the diagonal (it never hangs over the grass in play).

import type { StadiumSpec } from './spec'

export const CORNER_FLAG_HEIGHT = 1.5
export const CORNER_POST_DIAMETER = 0.04
/** The cloth: width along the post's outward diagonal, height down from the top. */
export const CORNER_FLAG_WIDTH = 0.45
export const CORNER_FLAG_DROP = 0.35

export interface CornerFlag {
  /** Foot of the post (world, meters). */
  x: number
  z: number
  /** Unit direction, on the ground, in which the cloth points (out of the field). */
  dx: number
  dz: number
}

export function cornerFlags(field: Pick<StadiumSpec['field'], 'length' | 'width'>): CornerFlag[] {
  const flags: CornerFlag[] = []
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      flags.push({ x: (sx * field.length) / 2, z: (sz * field.width) / 2, dx: sx / Math.SQRT2, dz: sz / Math.SQRT2 })
    }
  }
  return flags
}
