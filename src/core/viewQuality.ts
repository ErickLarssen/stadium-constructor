// "Mapa de calor da visão" (phase 24, step 2): how good the view is from each seat.
// Pure functions: no React, no three.js.
//
// Two measures per seat, both from REFERENCIAS.md §1 (FIFA 2.3):
//   - C value of its row: how far above the eyes of the person in front the sightline of the person
//     behind passes (Green Guide 12.3 formula, backwards). Measured with the REAL steps of the tier, so it
//     works for any rake (constant, progressive or C value).
//   - distance from the seat to the farthest corner of the field (same measure as the feasibility rule).
// They make 4 classes (best to worst): ótima, boa, aceitável, fora da norma.
//
// Simplifications (written down in docs/ARQUITETURA.md):
//   - the first row of each tier has nobody in front: only its distance counts;
//   - an upper tier does not check whether the edge of the tier below hides part of the field.

import { FEASIBILITY } from './feasibility'
import type { CornerTransition } from './transitionCorner'
import { hexToLinear } from './seatPattern'
import type { SeatTags } from './seatLayout'
import { MATRIX_SIZE } from './seatLayout'
import type { StadiumSpec } from './spec'
import { applyTransform, type PlacementTransform } from './standGeometry'
import { type RakeTier, rowRise, SEATED_EYE_HEIGHT } from './tierLayout'

/** REFERENCIAS.md §1 "Valor C": mín. 60 mm, preferível 90 mm, ótimo 120 mm [Norma] (FIFA 2.3). */
export const VIEW_C = { min: 60, preferred: 90, optimal: 120 } as const

/** 0 = fora da norma, 1 = aceitável, 2 = boa, 3 = ótima. */
export type ViewClass = 0 | 1 | 2 | 3

/** Colors of the classes, worst to best (red, yellow, light green, dark green). */
export const VIEW_CLASS_COLORS: readonly string[] = ['#d64545', '#e8c33a', '#8fd16a', '#1f9d55']

/** Names of the classes, worst to best (UI text). */
export const VIEW_CLASS_NAMES: readonly string[] = ['Fora da norma', 'Aceitável', 'Boa', 'Ótima']

/** Tolerance: a C value rake of 120 mm gives 119.9999999 mm, which is still 120. */
const EPSILON = 1e-6

/**
 * C value of every row of a tier, in millimeters (Green Guide 12.3, backwards):
 * C = D(N + R) / (D + T) − R, with D and R the eye of the person in FRONT (row n − 1) and N the step
 * up to row n. The first row has nobody in front: Infinity. The tier must be resolved (absolute values).
 */
export function rowCValues(tier: RakeTier & { transition?: CornerTransition }): number[] {
  // Phase 26, a corner ramp: each row gets the worse of the two sides (rows only one side has: that side's).
  if (tier.transition) return worstPerRow(tier.rows, rowCValues(tier.transition.from), rowCValues(tier.transition.to))
  const values: number[] = [Number.POSITIVE_INFINITY]
  for (let row = 1; row < tier.rows; row++) {
    const d = tier.setback + (row - 0.5) * tier.rowDepth
    const r = tier.baseHeight + rowRise(tier, row - 1) + SEATED_EYE_HEIGHT
    const n = rowRise(tier, row) - rowRise(tier, row - 1)
    values.push(d > 0 ? ((d * (n + r)) / (d + tier.rowDepth) - r) * 1000 : 0)
  }
  return values
}

/** Row by row, the smaller of two lists (a row missing from one list takes the other's value). */
export function worstPerRow(rows: number, a: readonly number[], b: readonly number[]): number[] {
  return Array.from({ length: rows }, (_, k) => Math.min(a[k] ?? Number.POSITIVE_INFINITY, b[k] ?? Number.POSITIVE_INFINITY))
}

/** The class of a seat from the C value of its row (mm) and its distance to the far corner of the field (m). */
export function viewClass(cValue: number, distance: number): ViewClass {
  if (cValue < VIEW_C.min - EPSILON || distance > FEASIBILITY.maxViewingDistance) return 0
  if (distance > FEASIBILITY.optimalViewingDistance) return 1
  if (cValue >= VIEW_C.optimal - EPSILON) return 3
  if (cValue >= VIEW_C.preferred - EPSILON) return 2
  return 1
}

/** Distance from a point (world) to the farthest corner of the field: the same measure as the feasibility rule. */
export function farCornerDistance(point: readonly [number, number, number], field: Pick<StadiumSpec['field'], 'length' | 'width'>): number {
  return Math.hypot(Math.abs(point[0]) + field.length / 2, point[1], Math.abs(point[2]) + field.width / 2)
}

/**
 * One color per seat (3 floats each, linear, ready for instanceColor). `matrices` are the seat matrices
 * of a section in its local frame (seatLayout.ts); `transform` turns them into the world; `rowC` is
 * rowCValues of the tier, indexed by the seat's row tag.
 */
export function viewQualityColors(
  matrices: Float32Array,
  tags: Pick<SeatTags, 'row'>,
  rowC: readonly number[],
  transform: PlacementTransform,
  field: Pick<StadiumSpec['field'], 'length' | 'width'>,
): Float32Array {
  const palette = VIEW_CLASS_COLORS.map(hexToLinear)
  const count = matrices.length / MATRIX_SIZE
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const at = i * MATRIX_SIZE
    const distance = farCornerDistance(applyTransform(transform, [matrices[at + 12], matrices[at + 13], matrices[at + 14]]), field)
    const c = rowC[tags.row[i]] ?? Number.POSITIVE_INFINITY
    colors.set(palette[viewClass(c, distance)], i * 3)
  }
  return colors
}
