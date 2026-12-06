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
  COMPACT_SEAT_FROM_BACK,
  compactCanopies,
  FLOOR_HEIGHT,
  PIT_DEPTH,
  PIT_WALL,
  pitHoles,
  SUNKEN_CANOPY,
  STAND_COVER_BACK,
  STAND_COVER_FRONT,
  SUNKEN_COVER_TOP,
  SEAT_O,
} from './benchGeometry'
import {
  AREA_TOUCHLINE_GAP,
  BENCH_BACK_CLEARANCE,
  benchStrip,
  COMPACT_BENCH_DEPTH,
  COMPACT_BENCH_FRONT,
  TRACK_BENCH_CLEARANCE,
  trackRoom,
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
import { sectionAisleStairs } from './aisleStairs'
import { legRow, rowPieces } from './rowLayout'
import { sectionSeatMatrices } from './seatLayout'
import { legSpanAtX, zoneLegs } from './seating'
import { resolvePlanLayout, type SeatLeg } from './sectionPlan'
import { buildStepProfile } from './standGeometry'
import { resolveTiers } from './tierLayout'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import type { StadiumShape, StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { TRACK_INNER_RADIUS } from './track'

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
  const withTrack = (style: 'pitch' | 'sunken', width?: number) => {
    const base = withBenches({ style }, 'oval')
    const spec = { ...base, layout: { ...base.layout, track: { ...base.layout.track, enabled: true } } }
    return width === undefined ? spec : { ...spec, field: { ...spec.field, width } }
  }

  for (const style of ['pitch', 'sunken'] as const) {
    it(`${style}: allowed with the track, compact, between the touchline and the first lane`, () => {
      const spec = withTrack(style)
      expect(benchIssues(spec)).toEqual([])
      expect(benchStrip(spec)).toEqual({ front: COMPACT_BENCH_FRONT, back: COMPACT_BENCH_FRONT + COMPACT_BENCH_DEPTH, compact: true })
      const touchline = -spec.field.width / 2
      const room = trackRoom(spec.field)
      // Everything of the bench (seats, floor or pit, cover) is between the touchline and the track.
      const parts = buildBenchParts(spec)
      const zs = [...centers(parts.seats), ...centers(parts.floors)].map(([, , z]) => z)
      for (let i = 2; i < parts.canopy.positions.length; i += 3) zs.push(parts.canopy.positions[i])
      expect(zs.length).toBeGreaterThan(0)
      for (const z of zs) {
        expect(touchline - z).toBeGreaterThanOrEqual(AREA_TOUCHLINE_GAP - 1e-4)
        expect(touchline - z).toBeLessThanOrEqual(room - TRACK_BENCH_CLEARANCE + 1e-4)
      }
      // The technical area too; and the pits (sunken) are the bench strip.
      for (const place of benchPlaces(spec)) expect(touchline - place.area.zFar).toBeLessThanOrEqual(room - TRACK_BENCH_CLEARANCE + 1e-4)
      for (const hole of pitHoles(spec)) expect(touchline - hole.zFar).toBeCloseTo(COMPACT_BENCH_FRONT + COMPACT_BENCH_DEPTH)
      expect(allTrianglesFaceTheirNormals(parts.canopy)).toBe(true)
    })
  }

  it('the cover of the compact benches is still over a seated head', () => {
    const spec = withTrack('pitch')
    const { front, back } = benchStrip(spec)
    const shape = compactCanopies(front, back).pitch
    const seatO = back - COMPACT_SEAT_FROM_BACK
    let lowest = Infinity
    for (let t = 0; t <= shape.endAngle; t += 0.01) {
      const [o, y] = canopyPoint(t, shape)
      if (o > seatO - 0.3 && o < seatO + 0.3) lowest = Math.min(lowest, y)
    }
    expect(lowest).toBeGreaterThan(FLOOR_HEIGHT + 0.42 + 0.95)
  })

  it('refused when the field is so wide that no room is left before the track; without the track, nothing changes', () => {
    expect(benchIssues(withTrack('pitch', 71))).toEqual(['Com a pista de atletismo, não sobra espaço para os bancos entre o gramado e a pista: diminua a largura do campo.'])
    const noTrack = withBenches({ style: 'sunken' }, 'oval')
    expect(benchStrip(noTrack)).toEqual({ front: BENCH_FRONT, back: BENCH_BACK, compact: false })
    // The track only exists in the oval: turned on in another shape it changes nothing.
    const rounded = { ...withTrack('pitch'), layout: { ...withTrack('pitch').layout, shape: 'rounded' as const } }
    expect(benchStrip(rounded).compact).toBe(false)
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
    // A wall at each end of each bench, on every bench row.
    expect(parts.floors.length / 16).toBe(2 * 2 * STAND_BENCH_ROWS)
    // The dashed line reaches back to the stand.
    expect(parts.dashes.length).toBeGreaterThan(0)
  })

  it('separated from the public: side and back panels and a low cover, over the heads, under the view of the row behind', () => {
    const spec = inStand({ seats: 14 })
    const tier = lowerTier(spec)
    const profile = buildStepProfile(tier)
    const parts = buildBenchParts(spec)
    expect(parts.canopy.positions.length).toBeGreaterThan(0)
    expect(parts.ribs.length).toBeGreaterThan(0)
    expect(allTrianglesFaceTheirNormals(parts.canopy)).toBe(true)
    // Nothing of it higher than STAND_COVER_BACK above the floor of the row behind the bench.
    const highest = Math.max(...Array.from({ length: parts.canopy.positions.length / 3 }, (_, i) => parts.canopy.positions[i * 3 + 1]))
    expect(highest).toBeCloseTo(profile[STAND_BENCH_ROWS].y + STAND_COVER_BACK)
    // Room for a seated head (1.3 m above the floor) under the cover, over every bench seat.
    const dFront = profile[0].dStart
    const dBack = profile[STAND_BENCH_ROWS - 1].dEnd
    const coverAt = (d: number) => profile[0].y + STAND_COVER_FRONT + ((highest - profile[0].y - STAND_COVER_FRONT) * (d - dFront)) / (dBack - dFront)
    for (const [, y, z] of centers(parts.seats)) {
      const d = -z - spec.field.width / 2
      expect(coverAt(d)).toBeGreaterThan(y + 1.3)
    }
    // Panels at both ends of each bench, facing out along x; the back panel at the back of the last bench row.
    const xs = new Set<number>()
    for (let i = 0; i < parts.canopy.normals.length; i += 9) if (Math.abs(parts.canopy.normals[i]) > 0.9) xs.add(Math.round(parts.canopy.positions[i] * 100) / 100)
    expect(xs.size).toBe(4)
  })

  for (const shape of ['rounded', 'oval'] as StadiumShape[]) {
    it(`${shape}: the aisle stairs stay where they were; only those inside a bench go`, () => {
      const none = withBenches({}, shape)
      delete none.benches
      const spec = inStand({ seats: 25, distance: 4 }, shape)
      const stairs = (s: StadiumSpec) => {
        const tier = lowerTier(s)
        const section = tier.sections.find((x) => x.placement.kind === 'side' && x.placement.side === 'west')!
        const nosings = sectionAisleStairs(west, tier, s.field, resolvePlanLayout(s), { ...section, bench: standBenchCut(s.benches) }).nosings
        return centers(nosings).map(([x, y, z]) => `${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`)
      }
      const before = new Set(stairs(none))
      const after = stairs(spec)
      // Every stair with the benches is one that was there before, in the same place.
      for (const key of after) expect(before.has(key)).toBe(true)
      // The ones that went are in the bench stretches of the first rows.
      const cut = standBenchCut(spec.benches)!
      const tier = lowerTier(spec)
      const top = buildStepProfile(tier)[STAND_BENCH_ROWS].y
      const kept = new Set(after)
      for (const key of before) {
        if (kept.has(key)) continue
        const [x, y] = key.split(' ').map(Number)
        expect(y).toBeLessThan(top)
        expect(Math.abs(x)).toBeGreaterThan(cut.inner - 1.5)
        expect(Math.abs(x)).toBeLessThan(cut.outer + 1.5)
      }
    })
  }

  it('allowed with the athletics track (the only style left there)', () => {
    const spec = inStand({}, 'oval')
    spec.layout = { ...spec.layout, track: { ...spec.layout.track, enabled: true } }
    expect(benchIssues(spec)).toEqual([])
    // The technical area stops at the inner edge of the track (not marked across the lanes).
    for (const place of benchPlaces(spec)) expect(-spec.field.width / 2 - place.area.zFar).toBeCloseTo(TRACK_INNER_RADIUS - spec.field.width / 2)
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

  it('off-center gaps do not cut the row (its aisles stay): they become drops of seats', () => {
    const leg: SeatLeg = { kind: 'line', start: [-10, 0], end: [10, 0] }
    const gaps = [
      { from: -Infinity, to: Infinity, width: 0, x: [5, 7] as const },
      { from: -Infinity, to: Infinity, width: 0, x: [-7, -5] as const },
    ]
    expect(zoneLegs([leg], { gaps }).map((piece) => piece.leg)).toEqual([leg])
    const pieces = rowPieces({ seatLegs: () => [leg] }, { gaps }, 0, [{ kind: 'classic' }], 10)
    expect(pieces.length).toBe(1)
    expect(pieces[0].drops).toEqual([
      [15, 17],
      [3, 5],
    ])
    // The same aisles as without the gaps; no seat touches a dropped stretch.
    const whole = legRow(20, 0.5, 10)
    const dropped = legRow(20, 0.5, 10, { kind: 'classic' }, [], pieces[0].drops)
    expect(dropped.aisles).toEqual(whole.aisles)
    for (const seat of dropped.seats) for (const [a, b] of pieces[0].drops) expect(seat + 0.25 <= a + 1e-9 || seat - 0.25 >= b - 1e-9).toBe(true)
    expect(dropped.seats.length).toBe(whole.seats.length - 8)
  })

})
