// The club crest painted on the grass beside the field (phase 27, step 6). Pure functions: no
// React, no three.js.
//
// Two crests along each touchline, a quarter of the field from the halfway line on each side, in the
// grass strip between the touchline and the ad boards (where the boards stand, even without boards:
// adBoards SIDE_OFFSET, kept inside the runoff). Same sizes and gaps as the crests behind the goals.
// A spot is skipped when it would touch a technical area of the benches (west side); there are none
// with the athletics track (the strip beside the field is the track there). The top of each crest
// points away from the field, like behind the goals.

import { RUNOFF_MARGIN, SIDE_OFFSET } from './adBoards'
import { benchPlaces } from './benches'
import { LINE_WIDTH } from './constants'
import { GOAL_END_CREST_GAP, GOAL_END_CREST_MIN, GOAL_END_CREST_SIZE } from './crest'
import { hasTrack } from './ovalLayout'
import type { StadiumSpec } from './spec'

export interface SideCrest {
  /** Center of the square (world, meters). */
  x: number
  z: number
  size: number
  /** +1: the east touchline (z > 0), the top of the crest points to +z; -1: the west one, to -z. */
  side: 1 | -1
}

/** Where the crests go along a touchline, as a share of the field length from its middle. */
export const SIDE_CREST_SPOT = 0.25

/** The crests beside the field (none when the strip is too narrow, or with the athletics track). */
export function sideCrests(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>): SideCrest[] {
  if (hasTrack(spec)) return []
  const { field } = spec
  const boards = Math.min(SIDE_OFFSET, Math.max(0, field.runoff - RUNOFF_MARGIN))
  const from = LINE_WIDTH / 2 + GOAL_END_CREST_GAP
  const to = boards - GOAL_END_CREST_GAP
  const size = Math.min(GOAL_END_CREST_SIZE, to - from)
  if (size < GOAL_END_CREST_MIN) return []
  const depth = (from + to) / 2
  const areas = benchPlaces(spec).map((place) => place.area)
  const crests: SideCrest[] = []
  for (const side of [1, -1] as const) {
    for (const s of [1, -1]) {
      const x = s * field.length * SIDE_CREST_SPOT
      // The technical areas are on the west touchline (z < 0).
      const touches = side === -1 && areas.some((area) => x + size / 2 > area.xMin - GOAL_END_CREST_GAP && x - size / 2 < area.xMax + GOAL_END_CREST_GAP)
      if (!touches) crests.push({ x, z: side * (field.width / 2 + depth), size, side })
    }
  }
  return crests
}
