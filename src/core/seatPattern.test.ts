import { describe, expect, it } from 'vitest'
import { resolvePlanLayout } from './sectionPlan'
import { sectionSeatGroups } from './seatLayout'
import { hexToLinear, patternIndex, type SeatPaint, seatColors } from './seatPattern'
import type { SeatPattern } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const spec = createLargeStadiumSpec()
const tier = resolveTiers(spec.tiers)[0]
const layout = resolvePlanLayout(spec)
const east = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'east')!
const BLUE = '#1d4fa3'
const WHITE = '#ffffff'
const RED = '#c8102e'

/** Colors of the east side of the lower tier with this paint (and optionally a tribune). */
function paintEast(paint: Partial<SeatPaint>, tribune = false) {
  const section = tribune ? { ...east, tribune: { width: 20 } } : east
  const groups = sectionSeatGroups(section.placement, tier, spec.field, layout, section)
  return groups.map((group) => ({
    tags: group.tags,
    colors: seatColors(group.tags, { base: BLUE, ownColor: false, tribune: RED, seed: east.id, ...paint }),
  }))
}

const colorOf = (colors: Float32Array, i: number) => Array.from(colors.slice(i * 3, i * 3 + 3))
const linear = (hex: string) => hexToLinear(hex).map((c) => Math.fround(c))

describe('hexToLinear', () => {
  it('converts the sRGB color to linear like three.js does', () => {
    expect(hexToLinear('#ffffff')).toEqual([1, 1, 1])
    expect(hexToLinear('#000000')).toEqual([0, 0, 0])
    expect(hexToLinear('#808080')[0]).toBeCloseTo(0.2158, 3)
  })
})

describe('patterns', () => {
  const rows: SeatPattern = { kind: 'rows', colors: [BLUE, WHITE], band: 3 }

  it('rows: bands of `band` rows, colors in turn', () => {
    expect([0, 1, 2, 3, 5, 6].map((row) => patternIndex(rows, row, 0, 0, 0))).toEqual([0, 0, 0, 1, 1, 0])
  })

  it('blocks: each block between aisles in the next color', () => {
    const blocks: SeatPattern = { kind: 'blocks', colors: [BLUE, WHITE, RED], band: 1 }
    expect([0, 1, 2, 3].map((block) => patternIndex(blocks, 0, block, 0, 0))).toEqual([0, 1, 2, 0])
  })

  it('mosaic: always the same for the same seat, and uses every color in about equal parts', () => {
    const mosaic: SeatPattern = { kind: 'mosaic', colors: [BLUE, WHITE, RED], band: 1 }
    expect(patternIndex(mosaic, 4, 0, 17, 99)).toBe(patternIndex(mosaic, 4, 0, 17, 99))
    const counts = [0, 0, 0]
    for (let row = 0; row < 30; row++) for (let column = 0; column < 200; column++) counts[patternIndex(mosaic, row, 0, column, 7)]++
    for (const count of counts) expect(count / 6000).toBeGreaterThan(0.3)
  })
})

describe('seatColors', () => {
  it('plain: every seat in the base color', () => {
    const [{ colors }] = paintEast({})
    expect(colorOf(colors, 0)).toEqual(linear(BLUE))
    expect(colorOf(colors, colors.length / 3 - 1)).toEqual(linear(BLUE))
  })

  it('a rows pattern paints the rows in bands, and the section color wins over it', () => {
    const pattern: SeatPattern = { kind: 'rows', colors: [BLUE, WHITE], band: 2 }
    const [{ tags, colors }] = paintEast({ pattern })
    for (let i = 0; i < tags.row.length; i += 97) {
      expect(colorOf(colors, i)).toEqual(linear(Math.floor(tags.row[i] / 2) % 2 === 0 ? BLUE : WHITE))
    }
    const [own] = paintEast({ pattern, ownColor: true, base: RED })
    expect(colorOf(own.colors, 0)).toEqual(linear(RED))
  })

  it('tribune seats always get the tribune color, even with a pattern', () => {
    const groups = paintEast({ pattern: { kind: 'mosaic', colors: [BLUE, WHITE], band: 1 } }, true)
    const armchairs = groups[1]
    expect(armchairs.tags.tribune.every((t) => t === 1)).toBe(true)
    expect(colorOf(armchairs.colors, 0)).toEqual(linear(RED))
    expect(groups[0].tags.tribune.every((t) => t === 0)).toBe(true)
  })

  it('tags: rows go up from 0 and columns start at 0 on every row', () => {
    const [{ tags }] = paintEast({})
    expect(tags.row[0]).toBe(0)
    expect(tags.column[0]).toBe(0)
    expect(Math.max(...tags.row)).toBe(tier.rows - 1)
    const firstOfRow1 = tags.row.indexOf(1)
    expect(tags.column[firstOfRow1]).toBe(0)
    expect(tags.block[firstOfRow1]).toBe(0)
    expect(Math.max(...tags.block)).toBeGreaterThan(0)
  })
})
