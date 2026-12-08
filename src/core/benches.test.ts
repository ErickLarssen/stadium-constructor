import { describe, expect, it } from 'vitest'
import { TUNNEL_OPENING } from './adBoards'
import {
  AREA_SIDE,
  AREA_TOUCHLINE_GAP,
  areaLength,
  BENCH_SEAT_WIDTH,
  benchIssues,
  benchLength,
  benchPlaces,
  type Benches,
  CORNER_CLEARANCE,
  DEFAULT_BENCHES,
  distanceLimits,
  MIN_AREA_GAP,
  PITCH_BENCH_ROOM,
  standFront,
} from './benches'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

/** Through a share link and back (validated on the way in). */
function throughLink(spec: StadiumSpec): StadiumSpec | null {
  const result = specFromLinkData(specToLinkData(spec))
  return result.ok ? result.spec : null
}

function withBenches(benches: Partial<Benches> = {}, base: StadiumSpec = createLargeStadiumSpec()): StadiumSpec {
  return { ...base, benches: { ...DEFAULT_BENCHES, ...benches } }
}

/** The spec with the lower tier changed. */
function withLower(spec: StadiumSpec, change: (tier: StadiumSpec['tiers'][number]) => StadiumSpec['tiers'][number]): StadiumSpec {
  return { ...spec, tiers: spec.tiers.map((tier) => (tier.level === 0 ? change(tier) : tier)) }
}

const messages = (spec: StadiumSpec): string[] => {
  const result = stadiumSpecSchema.safeParse(spec)
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

describe('old stadiums', () => {
  it('a stadium without the block is valid and has no benches', () => {
    for (const spec of [createDefaultSpec(), createLargeStadiumSpec()]) {
      expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
      expect(benchPlaces(spec)).toEqual([])
      expect(benchIssues(spec)).toEqual([])
    }
  })

  it('an old link (no block) opens unchanged', () => {
    const spec = createLargeStadiumSpec()
    expect(throughLink(spec)).toEqual(spec)
  })

  it('the defaults are valid in the default and the large stadium; a link keeps them', () => {
    expect(messages(withBenches({}, createDefaultSpec()))).toEqual([])
    expect(messages(withBenches())).toEqual([])
    expect(throughLink(withBenches())).toEqual(withBenches())
  })
})

describe('schema', () => {
  it('seats from 6 to 25, whole; known styles and seat models; color #rrggbb', () => {
    expect(stadiumSpecSchema.safeParse(withBenches({ seats: 6 })).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withBenches({ seats: 25 })).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withBenches({ seats: 5 })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withBenches({ seats: 26 })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withBenches({ seats: 10.5 })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withBenches({ style: 'roof' as Benches['style'] })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withBenches({ seatModel: 'sofa' as Benches['seatModel'] })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withBenches({ color: '#12ab34' })).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withBenches({ color: 'red' })).success).toBe(false)
  })
})

describe('places', () => {
  it('two benches, mirror images across the halfway line, on the west side', () => {
    const [north, south] = benchPlaces(withBenches({ distance: 9, seats: 12 }))
    expect(north.half).toBe(1)
    expect(south.half).toBe(-1)
    expect(north.xMin).toBeCloseTo(-south.xMax)
    expect(north.xMax).toBeCloseTo(-south.xMin)
    expect(north.area.xMin).toBeCloseTo(-south.area.xMax)
    expect(north.area.zNear).toBe(south.area.zNear)
    expect(north.area.zFar).toBe(south.area.zFar)
    expect(north.area.zNear).toBeLessThan(0)
  })

  it('technical area: 1 m beyond the seats on each side, front 1 m from the touchline (IFAB Law 3)', () => {
    const spec = withBenches({ distance: 9, seats: 12 })
    for (const place of benchPlaces(spec)) {
      expect(place.xMin - place.area.xMin).toBeCloseTo(AREA_SIDE)
      expect(place.area.xMax - place.xMax).toBeCloseTo(AREA_SIDE)
      expect(place.xMax - place.xMin).toBeCloseTo(12 * BENCH_SEAT_WIDTH)
      expect(-spec.field.width / 2 - place.area.zNear).toBeCloseTo(AREA_TOUCHLINE_GAP)
      expect(place.area.zFar).toBeLessThan(place.area.zNear)
    }
    const [north] = benchPlaces(spec)
    expect(north.area.xMin).toBeCloseTo(9)
    expect(areaLength(12)).toBeCloseTo(benchLength(12) + 2 * AREA_SIDE)
  })
})

describe('distance limits', () => {
  it('without a tunnel on the side: the two areas never touch; the area ends CORNER_CLEARANCE before the goal line', () => {
    const spec = createLargeStadiumSpec()
    const limits = distanceLimits(spec, 14)
    expect(limits.min).toBeCloseTo(MIN_AREA_GAP / 2)
    expect(limits.minReason).toBe('areas')
    expect(limits.max + areaLength(14)).toBeCloseTo(spec.field.length / 2 - CORNER_CLEARANCE)
    // More seats: a smaller maximum.
    expect(distanceLimits(spec, 25).max).toBeLessThan(distanceLimits(spec, 6).max)
  })

  it('with the tunnel in the middle of the side: clear of its mouth', () => {
    const spec = withLower(createLargeStadiumSpec(), (tier) => ({ ...tier, tunnel: { kind: 'fixed', position: 'side' } }))
    const limits = distanceLimits(spec, 14)
    expect(limits.min).toBeCloseTo(TUNNEL_OPENING / 2)
    expect(limits.minReason).toBe('tunnel')
    // A tunnel on the diagonal does not matter.
    const end = withLower(createLargeStadiumSpec(), (tier) => ({ ...tier, tunnel: { kind: 'fixed', position: 'corner' } }))
    expect(distanceLimits(end, 14).minReason).toBe('areas')
  })

  it('accepts the limits, refuses outside them with the numbers in the message', () => {
    const spec = createLargeStadiumSpec()
    const { min, max } = distanceLimits(spec, 14)
    expect(messages(withBenches({ distance: min }))).toEqual([])
    expect(messages(withBenches({ distance: max }))).toEqual([])
    const far = messages(withBenches({ distance: max + 0.5 }))
    expect(far.length).toBe(1)
    expect(far[0]).toMatch(/^A distância dos bancos à linha do meio deve ficar entre 0,5 m e [0-9,]+ m\.$/)
    expect(messages(withBenches({ distance: 0.2 }))[0]).toContain('entre 0,5 m')
  })

  it('a short field with many seats: the benches do not fit', () => {
    const spec = { ...withBenches({ seats: 25, distance: 1 }), field: { ...createLargeStadiumSpec().field, length: 40 } }
    expect(distanceLimits(spec, 25).max).toBeLessThan(distanceLimits(spec, 25).min)
    expect(benchIssues(spec)).toContain('Os bancos não cabem na lateral: diminua o número de assentos.')
  })
})

describe('rules', () => {
  it('tunnel on the side: refused inside its mouth, with its own message', () => {
    const tunnel = withLower(createLargeStadiumSpec(), (tier) => ({ ...tier, tunnel: { kind: 'fixed', position: 'side' } }))
    expect(messages(withBenches({ distance: 2 }, tunnel))).toContain('Os bancos não podem invadir a saída do túnel de vestiário.')
    expect(messages(withBenches({ distance: TUNNEL_OPENING / 2 }, tunnel))).toEqual([])
  })

  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
    it(`${shape}: pitch level needs room between the touchline and the first row`, () => {
      const base = createLargeStadiumSpec()
      base.layout = { ...base.layout, shape }
      // Large test stadium: first row 8 m from the touchline (more on the oval).
      expect(standFront(base, 6, 6 + areaLength(14))).toBeGreaterThanOrEqual(8 - 1e-6)
      expect(messages(withBenches({ style: 'pitch' }, base))).toEqual([])
      const tight = withLower(base, (tier) => ({ ...tier, setback: 2 }))
      const room = standFront(tight, 6, 6 + areaLength(14))
      if (room < PITCH_BENCH_ROOM) {
        expect(messages(withBenches({ style: 'pitch' }, tight))).toContain(
          'Os bancos no nível do campo precisam de 4,8 m entre a linha lateral e a primeira fileira: afaste o anel inferior do campo.',
        )
      }
      // In the stand there is no room rule (the bench is in the rows).
      expect(messages(withBenches({ style: 'stand' }, tight))).toEqual([])
    })
  }

  it('the oval gives more room than the setback (its sides bend away from the field)', () => {
    const base = withLower(createLargeStadiumSpec(), (tier) => ({ ...tier, setback: 2 }))
    const oval = { ...base, layout: { ...base.layout, shape: 'oval' as const } }
    expect(standFront(oval, 6, 15)).toBeGreaterThan(standFront(base, 6, 15))
    expect(standFront(base, 6, 15)).toBeCloseTo(2)
  })

  it('no lower tier on the west side: pitch level is fine (all room), in the stand is refused', () => {
    const open = withLower(createLargeStadiumSpec(), (tier) => ({
      ...tier,
      sections: tier.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'west' ? { ...s, enabled: false } : s)),
    }))
    expect(standFront(open, 6, 15)).toBe(Infinity)
    expect(messages(withBenches({ style: 'pitch' }, open))).toEqual([])
    expect(messages(withBenches({ style: 'stand' }, open))).toEqual(['Os bancos na arquibancada precisam do anel inferior construído no lado oeste.'])
  })

  it('in the stand: not inside the tribuna de honra', () => {
    const tribune = withLower(createLargeStadiumSpec(), (tier) => ({
      ...tier,
      sections: tier.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'west' ? { ...s, tribune: { width: 30 } } : s)),
    }))
    expect(messages(withBenches({ style: 'stand', distance: 10 }, tribune))).toEqual(['Os bancos na arquibancada não podem invadir a tribuna de honra.'])
    expect(messages(withBenches({ style: 'stand', distance: 15 }, tribune))).toEqual([])
    // At pitch level the tribune does not matter.
    expect(messages(withBenches({ style: 'pitch', distance: 10 }, tribune))).toEqual([])
  })
})
