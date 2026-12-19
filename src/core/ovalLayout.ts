// Oval (elliptical) stadium: where the ellipse of the first row goes.
// Pure functions: no React, no three.js.
//
// Every row of an oval stadium is an ellipse around the field center. A row at distance d
// (the same "distance from the field line" used by every shape) has semi-axes
//   along X (behind the goals):      field.length / 2 + d + offset.x
//   along Z (along the touchlines):  field.width  / 2 + d + offset.z
// so the rows of all tiers are evenly spaced rings.
//
// offset.x comes from the user ("Espaço atrás dos gols", layout.ovalEndSpace).
// offset.z is automatic: the smallest value that keeps the first row of the lower tier
// outside every "keep-out" point (the corner of the runoff strip, plus a margin).
// A long oval (more space behind the goals) can come closer along the touchlines.
// With the athletics track on, the outside of the track is a keep-out area too.
//
// Phase 25: the rings can be superellipses (|x/a|^n + |z/b|^n = 1, see superellipse.ts); n = 2
// is the ellipse. A squarer ring (bigger n) reaches the field corner sooner, so the same
// keep-out rule uses n too.

import type { StadiumSpec } from './spec'
import { nthRoot, OVAL_EXPONENT } from './superellipse'
import { trackKeepOut } from './track'

/** Margin between the corner of the runoff strip and the first row. */
export const OVAL_CORNER_MARGIN = 1
/** The automatic minimum end space keeps the touchline side at most this much farther than a normal stand. */
export const OVAL_MAX_SIDE_EXTRA = 25
/** Upper limit of the "Espaço atrás dos gols" slider (extra meters behind the goals). */
export const OVAL_MAX_END_SPACE = 80

/** Extra distance of the oval rings beyond the field line, behind the goals (x) and along the touchlines (z). */
export interface OvalOffset {
  x: number
  z: number
}

/** A point [x, z] (in the first quarter, x ≥ 0, z ≥ 0) that the first row must go around. */
export type KeepOutPoint = [number, number]

/** The corner of the runoff strip, plus a margin. */
export function runoffKeepOut(field: StadiumSpec['field']): KeepOutPoint {
  return [field.length / 2 + field.runoff + OVAL_CORNER_MARGIN, field.width / 2 + field.runoff + OVAL_CORNER_MARGIN]
}

/**
 * Smallest end space (extra meters behind the goals) allowed for a first row at
 * \`firstRow\` meters from the field line: below it, the touchline side would have to move
 * more than OVAL_MAX_SIDE_EXTRA away to go around the keep-out points.
 */
export function minOvalEndSpace(
  field: StadiumSpec['field'],
  firstRow: number,
  keepOut: readonly KeepOutPoint[],
  exponent: number = OVAL_EXPONENT.ellipse,
): number {
  const maxB = field.width / 2 + firstRow + OVAL_MAX_SIDE_EXTRA
  let minA = field.length / 2 + firstRow
  for (const [px, pz] of keepOut) {
    const ratio = Math.min(pz / maxB, 0.999)
    minA = Math.max(minA, px / nthRoot(1 - (exponent === 2 ? ratio * ratio : ratio ** exponent), exponent))
  }
  // Whole meters, rounded up (the slider moves 1 m at a time).
  return Math.max(0, Math.ceil(minA - field.length / 2 - firstRow - 1e-9))
}

/**
 * The offsets of an oval stadium whose first row is \`firstRow\` meters from the field line.
 * The end space is raised to its minimum if needed (so the drawing is always valid).
 */
export function ovalOffset(
  field: StadiumSpec['field'],
  firstRow: number,
  endSpace: number,
  keepOut: readonly KeepOutPoint[] = [runoffKeepOut(field)],
  exponent: number = OVAL_EXPONENT.ellipse,
): OvalOffset {
  const x = Math.max(endSpace, minOvalEndSpace(field, firstRow, keepOut, exponent))
  const a = field.length / 2 + firstRow + x
  let b = field.width / 2 + firstRow
  for (const [px, pz] of keepOut) {
    b = Math.max(b, pz / nthRoot(1 - (px / a) ** exponent, exponent))
  }
  return { x, z: b - field.width / 2 - firstRow }
}

/** Where the first row of the lower tier starts (or the runoff, with no tiers). */
export function firstRowDistance(spec: Pick<StadiumSpec, 'tiers' | 'field'> & Partial<Pick<StadiumSpec, 'layout'>>): number {
  // Phase 42: with the remodeled lower ring, the oval stays where the old lower tier put it.
  const oval = spec.layout && activeFrontRing({ layout: spec.layout })?.oval
  if (oval) return oval.setback
  return spec.tiers.find((tier) => tier.level === 0)?.setback ?? spec.field.runoff
}

/**
 * The new lower ring in front of the oval (phase 35, core/frontRing.ts), when it applies: only in an
 * oval whose two ends follow the shape (a straight end has no oval to stop at).
 */
export function activeFrontRing(spec: Pick<StadiumSpec, 'layout'>): StadiumSpec['layout']['frontRing'] {
  const { layout } = spec
  if (layout.shape !== 'oval' || !layout.frontRing) return undefined
  const ends = layout.ends
  return !ends || (ends.north === 'same' && ends.south === 'same') ? layout.frontRing : undefined
}

/**
 * Every point the first row must go around: the runoff corner and, with the track on, the track.
 * With the new lower ring (phase 35) the track is gone but the oval stays where it was, so the
 * track still counts here.
 */
export function ovalKeepOut(spec: Pick<StadiumSpec, 'field' | 'layout'>): KeepOutPoint[] {
  const keepsTrackSpace = spec.layout.track.enabled || activeFrontRing(spec) !== undefined
  return keepsTrackSpace ? [runoffKeepOut(spec.field), ...trackKeepOut()] : [runoffKeepOut(spec.field)]
}

/** The exponent of the oval rings: 2 (ellipse) unless the stadium has its own (phase 25). */
export function ovalExponent(spec: Pick<StadiumSpec, 'layout'>): number {
  return spec.layout.ovalExponent ?? OVAL_EXPONENT.ellipse
}

/** Whether the athletics track is drawn: only in oval stadiums, when turned on (never with the new lower ring). */
export function hasTrack(spec: Pick<StadiumSpec, 'layout'>): boolean {
  return spec.layout.shape === 'oval' && spec.layout.track.enabled && activeFrontRing(spec) === undefined
}
