import { beforeEach, describe, expect, it } from 'vitest'
import { stadiumSeats, type WalkSeat } from '../core/seatWalk'
import { createDefaultSpec } from '../core/spec'
import { useSeatViewStore } from './useSeatViewStore'
import { useStadiumStore } from './useStadiumStore'

const seatView = () => useSeatViewStore.getState()

/** A seat of the east side, in a row, near the halfway line. */
function eastSeat(row: number): WalkSeat {
  const all = stadiumSeats(useStadiumStore.getState().spec)
  return all.seats
    .filter((s) => s.placement.kind === 'side' && s.placement.side === 'east' && s.row === row)
    .reduce((best, s) => (Math.abs(s.position[0]) < Math.abs(best.position[0]) ? s : best))
}

describe('walking with the arrows (phase 43)', () => {
  beforeEach(() => {
    useStadiumStore.getState().setSpec(createDefaultSpec())
    useSeatViewStore.setState({ seat: null, picking: false, keepHead: false })
  })

  it('does nothing in the general view', () => {
    seatView().move('right')
    expect(seatView().seat).toBeNull()
  })

  it('moves to the neighbour seat and keeps the head turned; a clicked seat looks at the field', () => {
    const { level: _l, lastRow: _r, ...start } = eastSeat(5)
    seatView().sit(start)
    expect(seatView().keepHead).toBe(false)
    seatView().move('right')
    const right = seatView().seat!
    expect(right.row).toBe(5)
    expect(right.position[0]).toBeGreaterThan(start.position[0])
    expect(seatView().keepHead).toBe(true)
    seatView().move('back')
    expect(seatView().seat!.row).toBe(6)
    seatView().move('left')
    seatView().move('front')
    expect(seatView().seat).toMatchObject({ sectionId: start.sectionId, model: start.model, index: start.index })
    seatView().sit(start)
    expect(seatView().keepHead).toBe(false)
  })

  it('stays on the seat when there is nothing in that direction (front row of the lowest tier)', () => {
    const { level: _l, lastRow: _r, ...first } = eastSeat(0)
    seatView().sit(first)
    seatView().move('front')
    expect(seatView().seat).toEqual(first)
  })

  it('walks on the stadium as it is now, after an edit', () => {
    const { level: _l, lastRow: _r, ...start } = eastSeat(5)
    seatView().sit(start)
    const tier = useStadiumStore.getState().spec.tiers[0]
    useStadiumStore.getState().updateTier(tier.id, { rows: tier.rows + 4 })
    for (let i = 0; i < tier.rows + 10; i++) seatView().move('back')
    expect(seatView().seat!.row).toBe(tier.rows + 3)
  })
})
