import { describe, expect, it } from 'vitest'
import {
  RAIN_ANGLES,
  RAIN_CLASS_COLORS,
  rainAngle,
  rainClass,
  rainColors,
  rainCover,
  rowRainAngles,
  sectionRainSpan,
} from './rainCover'
import { hexToLinear } from './seatPattern'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { resolveTiers } from './tierLayout'

const WEST = { kind: 'side', side: 'west' } as const

function withRoof(coverage: StadiumSpec['roof']['coverage'], extra: Partial<StadiumSpec['roof']> = {}): StadiumSpec {
  const spec = createDefaultSpec()
  return { ...spec, roof: { ...spec.roof, coverage, ...extra } }
}

function westAngles(spec: StadiumSpec): number[] {
  const [tier] = resolveTiers(spec.tiers)
  return rowRainAngles(tier, sectionRainSpan(rainCover(spec), WEST))
}

describe('rainAngle', () => {
  it('is 0 with no roof, or when the seat is in front of the edge', () => {
    expect(rainAngle(20, 5, null)).toBe(0)
    expect(rainAngle(10, 5, { dFront: 12, heightFront: 20 })).toBe(0)
  })

  it('is measured from the vertical: 10 m behind and 10 m below the edge is 45°', () => {
    expect(rainAngle(22, 10, { dFront: 12, heightFront: 20 })).toBeCloseTo(45)
  })
})

describe('rainClass', () => {
  it('follows FIFA 2.5: more than 30° well protected, 15° to 30° moderate, less than 15° little', () => {
    expect(rainClass(RAIN_ANGLES.good + 0.1)).toBe(2)
    expect(rainClass(RAIN_ANGLES.good)).toBe(1)
    expect(rainClass(RAIN_ANGLES.moderate)).toBe(1)
    expect(rainClass(RAIN_ANGLES.moderate - 0.1)).toBe(0)
    expect(rainClass(0)).toBe(0)
  })
})

describe('rowRainAngles', () => {
  it('without a roof, every row gets wet', () => {
    expect(westAngles(withRoof('none')).every((a) => a === 0)).toBe(true)
  })

  it('with a full roof, the back rows are drier than the front rows, and the back is well protected', () => {
    const angles = westAngles(withRoof('full'))
    for (let i = 1; i < angles.length; i++) expect(angles[i]).toBeGreaterThanOrEqual(angles[i - 1])
    expect(rainClass(angles[angles.length - 1])).toBe(2)
  })

  it('half a roof protects less than a full roof', () => {
    const full = westAngles(withRoof('full'))
    const partial = westAngles(withRoof('partial'))
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
    expect(sum(partial)).toBeLessThan(sum(full))
    expect(partial[0]).toBe(0)
  })
})

describe('rainCover', () => {
  it('a closed retractable roof (roofs on both touchline sides) keeps everybody dry', () => {
    expect(rainCover(withRoof('full', { retractable: { closed: true } })).allCovered).toBe(true)
    expect(rainCover(withRoof('full', { retractable: { closed: false } })).allCovered).toBe(false)
    expect(rainCover(withRoof('none', { retractable: { closed: true } })).allCovered).toBe(false)
  })
})

describe('rainColors', () => {
  const dry = Array.from(new Float32Array(hexToLinear(RAIN_CLASS_COLORS[2]))).join()
  const wet = Array.from(new Float32Array(hexToLinear(RAIN_CLASS_COLORS[0]))).join()
  const tags = { row: new Uint16Array([0, 1]) }
  const seat = (colors: Float32Array, i: number) => Array.from(colors.slice(i * 3, i * 3 + 3)).join()

  it('paints each seat by the class of its row', () => {
    const colors = rainColors(tags, [0, 40])
    expect(seat(colors, 0)).toBe(wet)
    expect(seat(colors, 1)).toBe(dry)
  })

  it('paints every seat dry under a closed retractable roof', () => {
    const colors = rainColors(tags, [0, 0], true)
    expect(seat(colors, 0)).toBe(dry)
    expect(seat(colors, 1)).toBe(dry)
  })
})
