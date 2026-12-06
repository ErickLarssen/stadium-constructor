import { describe, expect, it } from 'vitest'
import { boardSlots, BOARD_LENGTH, TUNNEL_OPENING } from './adBoards'
import {
  BENCH_BACK,
  BENCH_FRONT,
  buildBenchParts,
  PITCH_CANOPY,
  canopyPoint,
  DASH,
  DASH_WIDTH,
  FLOOR_HEIGHT,
  PIT_DEPTH,
  PIT_WALL,
  pitHoles,
  SUNKEN_CANOPY,
  SUNKEN_COVER_TOP,
  SEAT_O,
} from './benchGeometry'
import {
  BENCH_BACK_CLEARANCE,
  benchIssues,
  benchOpenings,
  benchPlaces,
  type Benches,
  DEFAULT_BENCHES,
  rowSeats,
  STAND_BENCH_ROWS,
  standBenchCut,
  standFront,
  withFittedBenches,
} from './benches'
import { computeCapacity } from './capacity'
import { SEAT_WIDTH } from './constants'
import { sectionSeatMatrices } from './seatLayout'
import { legSpanAtX, zoneLegs } from './seating'
import { resolvePlanLayout, type SeatLeg } from './sectionPlan'
import { buildStepProfile } from './standGeometry'
import { resolveTiers } from './tierLayout'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import type { StadiumShape, StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

function withBenches(benches: Partial<Benches> = {}, shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  return { ...spec, benches: { ...DEFAULT_BENCHES, ...benches } }
}

/** Centers (x, y, z) of a list of matrices. */
const centers = (matrices: Float32Array): [number, number, number][] =>
  Array.from({ length: matrices.length / 16 }, (_, i) => [matrices[i * 16 + 12], matrices[i * 16 + 13], matrices[i * 16 + 14]])

describe('pitch-level benches', () => {
  it('no benches, or another style: nothing drawn', () => {
    const none = buildBenchParts(createLargeStadiumSpec())
    expect(none.seats.length + none.floors.length + none.dashes.length + none.canopy.positions.length).toBe(0)
  })

  it('as many seats as chosen, in two mirrored benches, facing the field', () => {
    const parts = buildBenchParts(withBenches({ seats: 11, distance: 7 }))
    const seats = centers(parts.seats)
    expect(seats.length).toBe(22)
    const xs = seats.map(([x]) => x).sort((a, b) => a - b)
    xs.forEach((x, i) => expect(x).toBeCloseTo(-xs[xs.length - 1 - i]))
    // Turned half a turn: the model's -z (its front) now points to +z (the field).
    for (let i = 0; i < parts.seats.length; i += 16) expect(parts.seats[i + 10]).toBe(-1)
  })

  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
    it(`${shape}: the benches fit between the touchline and the first row`, () => {
      const spec = withBenches({}, shape)
      const touchline = -spec.field.width / 2
      const [north] = benchPlaces(spec)
      const room = standFront(spec, north.area.xMin, north.area.xMax)
      expect(room).toBeGreaterThanOrEqual(BENCH_BACK + BENCH_BACK_CLEARANCE - 1e-6)
      const parts = buildBenchParts(spec)
      for (const [, , z] of [...centers(parts.seats), ...centers(parts.floors)]) {
        expect(touchline - z).toBeGreaterThanOrEqual(BENCH_FRONT - 1e-6)
        expect(touchline - z).toBeLessThanOrEqual(BENCH_BACK + 1e-6)
      }
      for (let i = 2; i < parts.canopy.positions.length; i += 3) {
        expect(touchline - parts.canopy.positions[i]).toBeLessThanOrEqual(BENCH_BACK + 1e-6)
        expect(touchline - parts.canopy.positions[i]).toBeGreaterThan(1)
      }
    })
  }

  it('the cover is over the seats, high enough to sit under, and faces out', () => {
    const parts = buildBenchParts(withBenches())
    expect(allTrianglesFaceTheirNormals(parts.canopy)).toBe(true)
    // At the back of the seat (SEAT_O + 0.25) the cover is well above a seated head.
    let lowest = Infinity
    for (let t = 0; t <= PITCH_CANOPY.endAngle; t += 0.01) {
      const [o, y] = canopyPoint(t)
      if (o > SEAT_O - 0.3 && o < SEAT_O + 0.3) lowest = Math.min(lowest, y)
    }
    expect(lowest).toBeGreaterThan(FLOOR_HEIGHT + 1.5)
    // The front edge reaches past the front of the seats.
    expect(canopyPoint(PITCH_CANOPY.endAngle)[0]).toBeLessThan(SEAT_O - 0.3)
    // Every seat is under the cover along x too.
    const seatXs = centers(parts.seats).map(([x]) => x)
    const coverXs = Array.from({ length: parts.canopy.positions.length / 3 }, (_, i) => parts.canopy.positions[i * 3])
    expect(Math.max(...coverXs)).toBeGreaterThan(Math.max(...seatXs))
    expect(Math.min(...coverXs)).toBeLessThan(Math.min(...seatXs))
  })

  it('the dashed line follows the technical area: front 1 m from the touchline, sides at its ends', () => {
    const spec = withBenches({ seats: 12, distance: 9 })
    const parts = buildBenchParts(spec)
    const areas = benchPlaces(spec).map((place) => place.area)
    for (const [x, , z] of centers(parts.dashes)) {
      const area = areas.find((a) => x >= a.xMin - DASH_WIDTH && x <= a.xMax + DASH_WIDTH)!
      expect(area).toBeDefined()
      const onFront = Math.abs(z - area.zNear) < 1e-6 && x >= area.xMin && x <= area.xMax
      const onSide = (Math.abs(x - area.xMin) < 1e-6 || Math.abs(x - area.xMax) < 1e-6) && z <= area.zNear && z >= area.zFar
      expect(onFront || onSide).toBe(true)
    }
    // Enough dashes to cover about half of the outline.
    const outline = areas.reduce((sum, a) => sum + (a.xMax - a.xMin) + 2 * (a.zNear - a.zFar), 0)
    expect((parts.dashes.length / 16) * DASH).toBeGreaterThan(outline * 0.4)
  })
})

describe('ad boards', () => {
  it('leave the technical areas free (and the tunnel)', () => {
    const spec = withBenches({ distance: 6 })
    const openings = benchOpenings(spec)
    const slots = boardSlots(spec.field, 'static', 1, 'side', openings)
    const west = slots.filter((slot) => slot.z < 0 && Math.abs(slot.z) < spec.field.width / 2 + 10 && Math.abs(slot.x) < spec.field.length / 2)
    expect(west.length).toBeGreaterThan(0)
    for (const slot of west) {
      const [a, b] = [slot.x - BOARD_LENGTH / 2, slot.x + BOARD_LENGTH / 2]
      for (const [from, to] of [...openings, [-TUNNEL_OPENING / 2, TUNNEL_OPENING / 2]]) expect(b <= from + 1e-6 || a >= to - 1e-6).toBe(true)
    }
    // Without benches the west side has more boards.
    expect(boardSlots(spec.field, 'static', 1, 'side').length).toBeGreaterThan(slots.length)
  })
})

describe('kept valid', () => {
  it('the distance moves inside its limits; impossible benches are taken out with the reason', () => {
    const far = withFittedBenches(withBenches({ distance: 80 }))
    expect(far.dropped).toBeNull()
    expect(far.spec.benches!.distance).toBeLessThan(80)
    const tight = withBenches()
    tight.tiers = tight.tiers.map((tier) => (tier.level === 0 ? { ...tier, setback: 2 } : tier))
    const result = withFittedBenches(tight)
    expect(result.spec.benches).toBeUndefined()
    expect(result.dropped).toContain('4,8 m')
  })
})

describe('sunken benches', () => {
  const sunken = (benches: Partial<Benches> = {}, shape: StadiumShape = 'rounded') => withBenches({ style: 'sunken', ...benches }, shape)

  it('the seats are below the grass, as many as chosen', () => {
    const parts = buildBenchParts(sunken({ seats: 9 }))
    const seats = centers(parts.seats)
    expect(seats.length).toBe(18)
    // The seat model is 0.42 m to the top of the seat: it ends below the ground.
    for (const [, y] of seats) {
      expect(y).toBeCloseTo(-PIT_DEPTH)
      expect(y + 0.42).toBeLessThan(0)
    }
  })

  it('a low cover: at most SUNKEN_COVER_TOP above the grass, over the seats, facing out', () => {
    const parts = buildBenchParts(sunken())
    expect(SUNKEN_COVER_TOP).toBeLessThanOrEqual(1.3)
    for (let i = 1; i < parts.canopy.positions.length; i += 3) expect(parts.canopy.positions[i]).toBeLessThanOrEqual(SUNKEN_COVER_TOP + 1e-6)
    expect(allTrianglesFaceTheirNormals(parts.canopy)).toBe(true)
    // Over the seat: the cover is above a seated head (head about 0.95 m above the seat bottom).
    let lowest = Infinity
    for (let t = 0; t <= SUNKEN_CANOPY.endAngle; t += 0.01) {
      const [o, y] = canopyPoint(t, SUNKEN_CANOPY)
      if (o > SEAT_O - 0.3 && o < SEAT_O + 0.3) lowest = Math.min(lowest, y)
    }
    expect(lowest).toBeGreaterThan(-PIT_DEPTH + 0.42 + 0.95)
    expect(canopyPoint(SUNKEN_CANOPY.endAngle, SUNKEN_CANOPY)[0]).toBeLessThan(BENCH_FRONT + PIT_WALL + 0.1)
  })

  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
    it(`${shape}: the pit stays off the pitch and before the stand; the ground holes match it`, () => {
      const spec = sunken({}, shape)
      const touchline = -spec.field.width / 2
      const holes = pitHoles(spec)
      expect(holes.length).toBe(2)
      for (const hole of holes) {
        // Off the pitch (beyond the touchline) and before the first row of the stand.
        expect(hole.zNear).toBeLessThan(touchline)
        expect(touchline - hole.zFar).toBeLessThanOrEqual(standFront(spec, Math.abs(hole.xMin), Math.abs(hole.xMax)) - BENCH_BACK_CLEARANCE + 1e-6)
      }
      // Every piece of the pit (floor, walls, steps) is inside a hole and below the grass.
      const parts = buildBenchParts(spec)
      for (const [x, y, z] of centers(parts.floors)) {
        expect(y).toBeLessThan(0)
        expect(holes.some((h) => x >= h.xMin - 1e-6 && x <= h.xMax + 1e-6 && z <= h.zNear + 1e-6 && z >= h.zFar - 1e-6)).toBe(true)
      }
      // The holes are the technical areas' length, between the bench's front and back.
      const places = benchPlaces(spec)
      holes.forEach((hole, i) => {
        expect(hole.xMin).toBeCloseTo(places[i].area.xMin)
        expect(hole.xMax).toBeCloseTo(places[i].area.xMax)
        expect(touchline - hole.zNear).toBeCloseTo(BENCH_FRONT)
        expect(touchline - hole.zFar).toBeCloseTo(BENCH_BACK)
      })
    })
  }

  it('no holes for the other styles', () => {
    expect(pitHoles(withBenches())).toEqual([])
    expect(pitHoles(createLargeStadiumSpec())).toEqual([])
  })
})

describe('athletics track', () => {
  it('pitch level and sunken are refused with the track (they would be on the lanes), fine without it', () => {
    const base = createLargeStadiumSpec()
    const track = { ...base, layout: { ...base.layout, shape: 'oval' as const, track: { ...base.layout.track, enabled: true } } }
    const noTrack = { ...track, layout: { ...track.layout, track: { ...track.layout.track, enabled: false } } }
    const message = 'Com a pista de atletismo, os bancos no nível do campo e os afundados ficariam sobre as raias.'
    for (const style of ['pitch', 'sunken'] as const) {
      expect(benchIssues({ ...track, benches: { ...DEFAULT_BENCHES, style } })).toEqual([message])
      expect(benchIssues({ ...noTrack, benches: { ...DEFAULT_BENCHES, style } })).toEqual([])
    }
    // The track only exists in the oval: turned on in another shape it changes nothing.
    const rounded = { ...track, layout: { ...track.layout, shape: 'rounded' as const } }
    expect(benchIssues({ ...rounded, benches: DEFAULT_BENCHES })).toEqual([])
  })
})

describe('sunken needs room too', () => {
  it('refused with the stand too close, with its own message', () => {
    const spec = withBenches({ style: 'sunken' })
    spec.tiers = spec.tiers.map((tier) => (tier.level === 0 ? { ...tier, setback: 2 } : tier))
    expect(benchIssues(spec)).toEqual(['Os bancos afundados precisam de 4,8 m entre a linha lateral e a primeira fileira: afaste o anel inferior do campo.'])
  })
})

describe('benches in the stand', () => {
  const inStand = (benches: Partial<Benches> = {}, shape: StadiumShape = 'rounded') => withBenches({ style: 'stand', ...benches }, shape)
  const west = { kind: 'side', side: 'west' } as const
  const lowerTier = (spec: StadiumSpec) => resolveTiers(spec.tiers).find((tier) => tier.level === 0)!

  /** Public seats of the west side of the lower tier, as drawn (world x, height of the step). */
  function westSeats(spec: StadiumSpec): { x: number; y: number }[] {
    const tier = lowerTier(spec)
    const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
    const matrices = sectionSeatMatrices(west, tier, spec.field, resolvePlanLayout(spec), { ...section, bench: standBenchCut(spec.benches) })
    // The west side is turned half a turn: world x is minus the local x.
    return centers(matrices).map(([x, y]) => ({ x: -x, y }))
  }

  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
    it(`${shape}: the public seats leave the bench stretches of the first rows, and capacity drops by exactly those`, () => {
      const none = withBenches({}, shape)
      delete none.benches
      const spec = inStand({}, shape)
      const tier = lowerTier(spec)
      const cut = standBenchCut(spec.benches)!
      // The first rows are the ones below the step after them (the stand curves in the oval: z does not say the row).
      const front = buildStepProfile(tier)[STAND_BENCH_ROWS].y - 1e-6
      const before = westSeats(none)
      const after = westSeats(spec)
      // No public seat left in the bench stretches of the first rows; behind them, nothing changed.
      for (const seat of after) {
        if (seat.y < front) expect(Math.abs(seat.x) <= cut.inner + 0.01 || Math.abs(seat.x) >= cut.outer - 0.01).toBe(true)
      }
      expect(after.filter((s) => s.y >= front).length).toBe(before.filter((s) => s.y >= front).length)
      const removed = before.length - after.length
      // About the seats that fit in the two stretches on the first rows (aisles can take a few).
      const fit = Math.floor((cut.outer - cut.inner) / SEAT_WIDTH)
      expect(removed).toBeGreaterThan(0)
      expect(removed).toBeLessThanOrEqual(2 * STAND_BENCH_ROWS * (fit + 1))
      // Capacity and drawing agree.
      expect(computeCapacity(none) - computeCapacity(spec)).toBe(removed)
    })
  }

  it('the bench seats sit on the first steps, in two mirrored benches facing the field, with walls at the ends', () => {
    const spec = inStand({ seats: 14 })
    const tier = lowerTier(spec)
    const steps = buildStepProfile(tier).slice(0, STAND_BENCH_ROWS)
    const parts = buildBenchParts(spec)
    const seats = centers(parts.seats)
    expect(seats.length).toBe(28)
    // 5 + 5 + 4 per bench (front rows full).
    for (const [i, step] of steps.entries()) {
      expect(seats.filter(([, y]) => Math.abs(y - step.y) < 1e-6).length).toBe(i < 2 ? 10 : 8)
    }
    // Mirrored across the halfway line.
    const north = seats.filter(([x]) => x > 0).map(([x, y, z]) => `${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`).sort()
    const south = seats.filter(([x]) => x < 0).map(([x, y, z]) => `${(-x).toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`).sort()
    expect(north).toEqual(south)
    // Facing the field (+z): the model faces its -z axis, which is the third column turned.
    for (let i = 0; i < parts.seats.length / 16; i++) expect(parts.seats[i * 16 + 10]).toBeLessThan(0)
    // Inside the stretch the public seats leave free.
    const cut = standBenchCut(spec.benches)!
    for (const [x] of seats) {
      expect(Math.abs(x)).toBeGreaterThan(cut.inner)
      expect(Math.abs(x)).toBeLessThan(cut.outer)
    }
    // A wall at each end of each bench, on every bench row; no cover, no ribs.
    expect(parts.floors.length / 16).toBe(2 * 2 * STAND_BENCH_ROWS)
    expect(parts.canopy.positions.length + parts.ribs.length).toBe(0)
    // The dashed line reaches back to the stand.
    expect(parts.dashes.length).toBeGreaterThan(0)
  })

  it('allowed with the athletics track (the only style left there)', () => {
    const spec = inStand({}, 'oval')
    spec.layout = { ...spec.layout, track: { ...spec.layout.track, enabled: true } }
    expect(benchIssues(spec)).toEqual([])
    expect(benchIssues({ ...spec, benches: { ...spec.benches!, style: 'pitch' } }).length).toBe(1)
  })

  it('splits the seats over the rows, so the technical area is shorter', () => {
    expect(rowSeats({ style: 'stand', seats: 14 })).toBe(5)
    expect(rowSeats({ style: 'stand', seats: 6 })).toBe(2)
    expect(rowSeats({ style: 'pitch', seats: 14 })).toBe(14)
  })
})

describe('off-center row gaps', () => {
  it('legSpanAtX finds the stretch of a leg inside an x range, either way along it', () => {
    expect(legSpanAtX({ kind: 'line', start: [-10, 0], end: [10, 0] }, 2, 5)).toEqual([12, 15])
    expect(legSpanAtX({ kind: 'line', start: [10, 0], end: [-10, 0] }, 2, 5)).toEqual([5, 8])
    expect(legSpanAtX({ kind: 'line', start: [-10, 0], end: [10, 0] }, 20, 25)).toBeNull()
  })

  it('a centered gap and off-center gaps cut the same row together', () => {
    const leg: SeatLeg = { kind: 'line', start: [-10, 0], end: [10, 0] }
    const pieces = zoneLegs([leg], {
      gaps: [
        { from: -Infinity, to: Infinity, width: 4 },
        { from: -Infinity, to: Infinity, width: 0, x: [5, 7] },
        { from: -Infinity, to: Infinity, width: 0, x: [-7, -5] },
      ],
    })
    const spans = pieces.map((p) => (p.leg.kind === 'line' ? [p.leg.start[0], p.leg.end[0]] : [])).map((s) => s.map((v) => Math.round(v * 1000) / 1000))
    expect(spans).toEqual([
      [-10, -7],
      [-5, -2],
      [2, 5],
      [7, 10],
    ])
  })
})
