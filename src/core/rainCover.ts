// "Quem se molha" (phase 24, step 3): how well the roof protects each seat from the rain.
// Pure functions: no React, no three.js.
//
// REFERENCIAS.md §5 "Proteção contra chuva" [Norma] (FIFA 2.5): the angle between the seat and the
// front edge of the roof (the drip line), measured from the vertical. The farther the edge reaches in
// front of the seat, and the lower it is, the bigger the angle and the drier the seat:
//   more than 30°: well protected; 15° to 30°: moderate (depends on the wind); less than 15°: little.
// A seat in front of the edge, or with no roof over it, is 0°.
//
// The cut of a section is the same all along it, so the angle is computed once per row and section.

import { hasRetractableSupport } from './retractableRoof'
import type { CornerTransition } from './transitionCorner'
import { type RoofSpan, stadiumRoofSpans } from './roofGeometry'
import type { SeatTags } from './seatLayout'
import { resolvePlanLayout } from './sectionPlan'
import { placementKey, type PlacementKey, type SectionPlacement, type StadiumSpec } from './spec'
import { type RakeTier, resolveTiers, rowRise, SEATED_EYE_HEIGHT } from './tierLayout'
import { hexToLinear } from './seatPattern'
import { VIEW_CLASS_COLORS, worstPerRow } from './viewQuality'

/** REFERENCIAS.md §5 "Proteção contra chuva": 15° and 30° from the vertical [Norma] (FIFA 2.5). */
export const RAIN_ANGLES = { moderate: 15, good: 30 } as const

/** 0 = pouca proteção, 1 = moderada, 2 = bem protegido. */
export type RainClass = 0 | 1 | 2

/** Same colors as the view map (red, yellow, dark green): one color language for both maps. */
export const RAIN_CLASS_COLORS: readonly string[] = [VIEW_CLASS_COLORS[0], VIEW_CLASS_COLORS[1], VIEW_CLASS_COLORS[3]]

/** Names of the classes, worst to best (UI text). */
export const RAIN_CLASS_NAMES: readonly string[] = ['Pouca proteção', 'Moderada', 'Bem protegido']

/**
 * Angle (degrees from the vertical) between an eye at distance `d` from the field line and height
 * `eye`, and the front edge of the roof. 0 with no roof or when the seat is in front of the edge.
 */
export function rainAngle(d: number, eye: number, span: Pick<RoofSpan, 'dFront' | 'heightFront'> | null): number {
  if (!span) return 0
  const ahead = d - span.dFront
  if (ahead <= 0) return 0
  const above = span.heightFront - eye
  if (above <= 0) return 90
  return (Math.atan2(ahead, above) * 180) / Math.PI
}

/** The class of an angle: more than 30° well protected, 15° to 30° moderate, less than 15° little. */
export function rainClass(angle: number): RainClass {
  if (angle > RAIN_ANGLES.good) return 2
  if (angle >= RAIN_ANGLES.moderate) return 1
  return 0
}

/**
 * Angle of every row of a tier under a roof piece (the eye above the middle of the row,
 * SEATED_EYE_HEIGHT above the step). The tier must be resolved (absolute values).
 */
export function rowRainAngles(tier: RakeTier & { transition?: CornerTransition }, span: RoofSpan | null): number[] {
  // Phase 26, a corner ramp: each row gets the worse of the two sides, each under its own end of the roof.
  if (tier.transition) {
    const { from, to } = tier.transition
    return worstPerRow(tier.rows, rowRainAngles(from, span?.ramp?.from ?? span), rowRainAngles(to, span?.ramp?.to ?? span))
  }
  const angles: number[] = []
  for (let row = 0; row < tier.rows; row++) {
    const d = tier.setback + (row + 0.5) * tier.rowDepth
    const eye = tier.baseHeight + rowRise(tier, row) + SEATED_EYE_HEIGHT
    angles.push(rainAngle(d, eye, span))
  }
  return angles
}

/** The roof over each section, and whether a closed retractable roof keeps everybody dry. */
export interface RainCover {
  allCovered: boolean
  spans: Partial<Record<PlacementKey, RoofSpan>>
}

export function rainCover(spec: Pick<StadiumSpec, 'tiers' | 'roof' | 'layout' | 'field'>): RainCover {
  const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec))
  // The retractable roof only exists with a roof on both touchline sides (same rule as the drawing).
  const allCovered = spec.roof.retractable?.closed === true && hasRetractableSupport(spans)
  const byKey: RainCover['spans'] = {}
  for (const { placement, span } of spans) byKey[placementKey(placement)] = span
  return { allCovered, spans: byKey }
}

/** The roof piece over one section (null = none). */
export function sectionRainSpan(cover: RainCover, placement: SectionPlacement): RoofSpan | null {
  return cover.spans[placementKey(placement)] ?? null
}

/** One color per seat (3 floats each, linear), from the class of its row. `allCovered`: every seat is dry. */
export function rainColors(tags: Pick<SeatTags, 'row'>, rowAngles: readonly number[], allCovered = false): Float32Array {
  const palette = RAIN_CLASS_COLORS.map(hexToLinear)
  const count = tags.row.length
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const cls = allCovered ? 2 : rainClass(rowAngles[tags.row[i]] ?? 0)
    colors.set(palette[cls], i * 3)
  }
  return colors
}
