import { describe, expect, it } from 'vitest'
import { computePlaces } from './capacity'
import { withFrontRing } from './frontRing'
import { nextSeat, outward, rightHand, stadiumSeats, type StadiumSeats, type WalkDirection, type WalkSeat } from './seatWalk'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { STADIUM_TEMPLATES } from './templates'

function template(id: string): StadiumSpec {
  return STADIUM_TEMPLATES.find((t) => t.id === id)!.create()
}

const FIELD = { length: 105, width: 68 }

/** A seat of a section, by row, near the middle of it (the seat closest to a point). */
function seatNear(all: StadiumSeats, sectionId: string, row: number, x: number, z: number): WalkSeat {
  const candidates = all.seats.filter((s) => s.sectionId === sectionId && s.row === row)
  expect(candidates.length).toBeGreaterThan(0)
  return candidates.reduce((best, s) =>
    Math.hypot(s.position[0] - x, s.position[2] - z) < Math.hypot(best.position[0] - x, best.position[2] - z) ? s : best,
  )
}

/** Walks n times in one direction (stops at null). */
function walk(all: StadiumSeats, from: WalkSeat, direction: WalkDirection, n: number, field = FIELD): WalkSeat[] {
  const path = [from]
  for (let i = 0; i < n; i++) {
    const next = nextSeat(all, path[path.length - 1], direction, field)
    if (!next) break
    path.push(next)
  }
  return path
}

describe('which way is back, left and right', () => {
  it('back is straight out on a touchline and behind a goal, diagonal in a corner', () => {
    expect(outward([0, 5, 50], FIELD)).toEqual([0, 1])
    expect(outward([70, 5, 0], FIELD)).toEqual([1, 0])
    const [x, z] = outward([62.5, 5, 44], FIELD)
    expect(x).toBeCloseTo(Math.SQRT1_2)
    expect(z).toBeCloseTo(Math.SQRT1_2)
  })

  it('on the east touchline (z > 0), looking at the field (−z), the right hand is +x (north)', () => {
    expect(rightHand([0, 5, 50], FIELD)).toEqual([1, -0])
    // Behind the north goal (+x), looking south (−x), the right hand is −z (west).
    const [x, z] = rightHand([70, 5, 0], FIELD)
    expect(x).toBeCloseTo(0)
    expect(z).toBe(-1)
  })
})

describe('stadiumSeats', () => {
  for (const [name, spec] of [
    ['default', createDefaultSpec()],
    ['Olympic, remodeled ring', withFrontRing(template('olympic'), true)],
    ['two tiers with boxes', template('modern-arena')],
  ] as const) {
    it(`${name}: one entry per seat drawn, with its row and tier`, () => {
      const all = stadiumSeats(spec)
      expect(all.seats.length).toBe(computePlaces(spec).seats)
      for (const [key, indices] of all.byRow) {
        for (const i of indices) expect(`${all.seats[i].tierId}:${all.seats[i].row}`).toBe(key)
      }
      expect(all.seats.every((s) => s.position.every(Number.isFinite))).toBe(true)
    })
  }
})

describe('nextSeat', () => {
  const spec = createDefaultSpec()
  const all = stadiumSeats(spec)
  const field = spec.field
  const east = all.seats.find((s) => s.placement.kind === 'side' && s.placement.side === 'east')!.sectionId

  it('right and left move one seat along the same row, and back again', () => {
    const start = seatNear(all, east, 5, 0, 50)
    const right = nextSeat(all, start, 'right', field)!
    expect(right.row).toBe(start.row)
    expect(right.tierId).toBe(start.tierId)
    // East side faces −z: the right hand is +x, about one seat width away.
    expect(right.position[0] - start.position[0]).toBeGreaterThan(0.3)
    expect(right.position[0] - start.position[0]).toBeLessThan(0.7)
    expect(nextSeat(all, right, 'left', field)).toBe(start)
  })

  it('walking along a row crosses the aisles and the empty corner and goes behind the goal', () => {
    const start = seatNear(all, east, 3, 0, 50)
    const path = walk(all, start, 'right', 1500, field)
    expect(path.every((s) => s.row === start.row && s.tierId === start.tierId)).toBe(true)
    // Inside a section, no step longer than an aisle plus a seat; from one section to the next, at most
    // the empty corner of this stadium (it has no corner seats). Never a jump across the stadium.
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1].position, path[i].position]
      const step = Math.hypot(a[0] - b[0], a[2] - b[2])
      expect(step).toBeLessThan(path[i - 1].sectionId === path[i].sectionId ? 4 : 20)
    }
    const sides = new Set(path.flatMap((s) => (s.placement.kind === 'side' ? [s.placement.side] : [])))
    expect([...sides].sort()).toEqual(['east', 'north', 'south', 'west'])
  })

  it('back and front move one row, near the same place', () => {
    const start = seatNear(all, east, 5, 0, 50)
    const behind = nextSeat(all, start, 'back', field)!
    expect(behind.row).toBe(6)
    expect(behind.position[2]).toBeGreaterThan(start.position[2])
    expect(Math.abs(behind.position[0] - start.position[0])).toBeLessThan(0.6)
    const front = nextSeat(all, start, 'front', field)!
    expect(front.row).toBe(4)
    expect(front.position[1]).toBeLessThan(start.position[1])
  })

  it('the front row of the lowest tier has no row in front; the top row of the highest has none behind', () => {
    const first = seatNear(all, east, 0, 0, 50)
    expect(nextSeat(all, first, 'front', field)).toBeNull()
    const top = all.seats.filter((s) => s.sectionId === east && s.lastRow)[0]
    const highest = Math.max(...all.seats.map((s) => s.level))
    if (top.level === highest) expect(nextSeat(all, top, 'back', field)).toBeNull()
  })

  it('from the last row it goes up to the first row of the tier above, and comes back down', () => {
    const arena = template('modern-arena')
    const seats = stadiumSeats(arena)
    expect(new Set(seats.seats.map((s) => s.level)).size).toBeGreaterThan(1)
    const lower = seats.seats.find((s) => s.level === 0 && s.lastRow && s.placement.kind === 'side' && s.placement.side === 'east')!
    const up = nextSeat(seats, lower, 'back', arena.field)!
    expect(up.level).toBe(1)
    expect(up.row).toBe(0)
    const down = nextSeat(seats, up, 'front', arena.field)!
    expect(down.level).toBe(0)
    expect(down.lastRow).toBe(true)
  })

  it('on the remodeled ring the rows go all the way round, through the corners, in small steps', () => {
    const ring = withFrontRing(template('olympic'), true)
    const seats = stadiumSeats(ring)
    const start = seats.seats.find((s) => s.level === 0 && s.row === 10 && s.placement.kind === 'side' && s.placement.side === 'east')!
    const path = walk(seats, start, 'left', 3000, ring.field)
    const sides = new Set(path.flatMap((s) => (s.placement.kind === 'side' ? [s.placement.side] : [])))
    expect([...sides].sort()).toEqual(['east', 'north', 'south', 'west'])
    expect(path.some((s) => s.placement.kind === 'corner')).toBe(true)
    expect(path.every((s) => s.row === 10)).toBe(true)
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1].position, path[i].position]
      expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeLessThan(4)
    }
  })
})
