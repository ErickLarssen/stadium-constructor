// "Câmera sentada" (phase 43, step 1): walk from seat to seat with the arrow keys.
// Pure: every seat of the stadium (made exactly as the scene makes them, so a seat here is the
// seat drawn there) and, for each arrow, the neighbour of the seat the user sits on.

import { standBenchCut } from './benches'
import { boxSectionIds } from './boxGeometry'
import type { ChosenSeat } from './seatCamera'
import { seatPosition, sectionSeatGroups } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierAt, type ResolvedTier } from './tierLayout'

type Vec3 = [number, number, number]

/** One seat of the stadium, in the world: everything the seated camera needs to sit there. */
export interface WalkSeat extends ChosenSeat {
  /** Level of its tier (0 = lowest). */
  level: number
  /** The last row of its section (the next row up is in the tier above). */
  lastRow: boolean
}

/** The four arrows: left and right along the row, back (up a row) and front (down a row). */
export type WalkDirection = 'left' | 'right' | 'back' | 'front'

/** Every seat of the stadium, grouped by tier and row for a quick search. */
export interface StadiumSeats {
  seats: WalkSeat[]
  /** Seat indices (in `seats`) of each tier row, by `${tierId}:${row}`. */
  byRow: Map<string, number[]>
  /** Tier ids by level. */
  tierAtLevel: Map<number, string>
}

/**
 * How far (horizontally) the first row of the tier above, or the last row of the tier below, may be
 * from the seat to be its neighbour. Farther than this, that tier is not there (a look).
 */
export const NEXT_TIER_REACH = 25

/**
 * How far (horizontally) the seat in the row behind or in front may be. A step is under 1 m deep;
 * farther than this, the row is not there at this place (a side with fewer rows) (a look).
 */
export const NEXT_ROW_REACH = 4

/**
 * A seat counts as being to the left or right only inside this cone around that direction
 * (cosine: 0.5 is 60° each way). It keeps a seat across the field out of a curved row (a look).
 */
const SIDE_CONE = 0.5

/** The key of a tier row in `byRow`. */
function rowKey(tierId: string, row: number): string {
  return `${tierId}:${row}`
}

/**
 * Every seat of the stadium. Each section is made as the scene makes it (the same tier as it is at
 * that place, without the box band where it has no boxes, the same sector type and benches cut),
 * so the model and index of a seat here find the same seat in the scene.
 */
export function stadiumSeats(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'benches'>): StadiumSeats {
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const boxIds = boxSectionIds(tiers, layout)
  const bench = standBenchCut(spec.benches)
  const seats: WalkSeat[] = []
  const byRow = new Map<string, number[]>()
  const tierAtLevel = new Map<number, string>()
  for (const tier of tiers) {
    tierAtLevel.set(tier.level, tier.id)
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      const own: ResolvedTier = tierAt(tier, section.placement)
      const drawn = boxIds.has(section.id) || !own.boxBand ? own : { ...own, boxBand: undefined }
      const westLower = tier.level === 0 && section.placement.kind === 'side' && section.placement.side === 'west'
      const groups = sectionSeatGroups(section.placement, drawn, spec.field, layout, {
        seating: section.seating,
        seatModel: section.seatModel,
        tribune: section.tribune?.width === undefined ? undefined : { width: section.tribune.width },
        bench: westLower ? bench : undefined,
      })
      const transform = sectionTransform(section.placement, spec.field)
      const last = groups.reduce((top, group) => group.tags.row.reduce((max, row) => Math.max(max, row), top), 0)
      for (const group of groups) {
        for (let index = 0; index < group.tags.row.length; index++) {
          const row = group.tags.row[index]
          const key = rowKey(tier.id, row)
          if (!byRow.has(key)) byRow.set(key, [])
          byRow.get(key)!.push(seats.length)
          seats.push({
            sectionId: section.id,
            tierId: tier.id,
            level: tier.level,
            model: group.model,
            index,
            placement: section.placement,
            row,
            lastRow: row === last,
            position: applyTransform(transform, seatPosition(group.matrices, index)),
          })
        }
      }
    }
  }
  return { seats, byRow, tierAtLevel }
}

/** The seat in the list that is the chosen seat (same section, model and index), or undefined. */
export function findSeat(all: StadiumSeats, seat: Pick<ChosenSeat, 'sectionId' | 'model' | 'index'>): WalkSeat | undefined {
  return all.seats.find((s) => s.sectionId === seat.sectionId && s.model === seat.model && s.index === seat.index)
}

/**
 * The horizontal direction from the field to a seat (where "back" is), from the nearest point of the
 * field: straight out on a touchline or behind a goal, diagonal in a corner.
 */
export function outward(position: Vec3, field: Pick<StadiumSpec['field'], 'length' | 'width'>): [number, number] {
  const nearX = Math.max(-field.length / 2, Math.min(field.length / 2, position[0]))
  const nearZ = Math.max(-field.width / 2, Math.min(field.width / 2, position[2]))
  const dx = position[0] - nearX
  const dz = position[2] - nearZ
  const length = Math.hypot(dx, dz)
  if (length > 1e-9) return [dx / length, dz / length]
  // On the field itself (never for a real seat): away from the center.
  const away = Math.hypot(position[0], position[2])
  return away > 1e-9 ? [position[0] / away, position[2] / away] : [0, 1]
}

/**
 * The right hand of someone sitting on the seat and looking at the field. Facing f = −outward on the
 * ground (y up), the right hand is (−f.z, f.x).
 */
export function rightHand(position: Vec3, field: Pick<StadiumSpec['field'], 'length' | 'width'>): [number, number] {
  const [ox, oz] = outward(position, field)
  return [oz, -ox]
}

/** Horizontal distance between two points. */
function flat(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2])
}

/** The nearest seat (by horizontal distance) among some seats, within `reach`, or null. */
function nearest(all: StadiumSeats, indices: readonly number[] | undefined, from: Vec3, reach = Infinity, keep: (seat: WalkSeat) => boolean = () => true): WalkSeat | null {
  let best: WalkSeat | null = null
  let bestDistance = reach
  for (const i of indices ?? []) {
    const seat = all.seats[i]
    if (!keep(seat)) continue
    const distance = flat(seat.position, from)
    if (distance < bestDistance) {
      best = seat
      bestDistance = distance
    }
  }
  return best
}

/**
 * The neighbour of a seat for an arrow, or null when there is none (the end of a row that does not go
 * all the way round, the top row of the highest tier, the front row of the lowest).
 * - left / right: the nearest seat of the same row on that hand (crossing aisles, the tunnel and
 *   into the next section);
 * - back / front: the nearest seat of the row behind / in front; from the last row, the first row of
 *   the tier above; from the first row, the last row of the tier below (rows within NEXT_ROW_REACH,
 *   tiers within NEXT_TIER_REACH).
 */
export function nextSeat(
  all: StadiumSeats,
  from: WalkSeat,
  direction: WalkDirection,
  field: Pick<StadiumSpec['field'], 'length' | 'width'>,
): WalkSeat | null {
  const here = from.position
  if (direction === 'left' || direction === 'right') {
    const [rx, rz] = rightHand(here, field)
    const sign = direction === 'right' ? 1 : -1
    return nearest(all, all.byRow.get(rowKey(from.tierId, from.row)), here, Infinity, (seat) => {
      if (seat === from) return false
      const dx = seat.position[0] - here[0]
      const dz = seat.position[2] - here[2]
      const length = Math.hypot(dx, dz)
      return length > 1e-6 && (sign * (dx * rx + dz * rz)) / length > SIDE_CONE
    })
  }
  if (direction === 'back') {
    const behind = nearest(all, all.byRow.get(rowKey(from.tierId, from.row + 1)), here, NEXT_ROW_REACH)
    if (behind) return behind
    const above = all.tierAtLevel.get(from.level + 1)
    return above === undefined ? null : nearest(all, all.byRow.get(rowKey(above, 0)), here, NEXT_TIER_REACH)
  }
  if (from.row > 0) return nearest(all, all.byRow.get(rowKey(from.tierId, from.row - 1)), here, NEXT_ROW_REACH)
  const below = all.tierAtLevel.get(from.level - 1)
  if (below === undefined) return null
  const lastRows = all.seats.flatMap((seat, i) => (seat.tierId === below && seat.lastRow ? [i] : []))
  return nearest(all, lastRows, here, NEXT_TIER_REACH)
}
