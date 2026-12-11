// Phase 27, step 3: stripes and text made of seat colors.
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { MOSAIC_MIN_ROWS, MOSAIC_ROW_MARGIN } from './crestMosaic'
import { planSeatGroups } from './seatLayout'
import { patternIndex } from './seatPattern'
import { roughTextAspect, seatTextFrame, seatTextMaxWidth } from './seatText'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type SeatPattern } from './spec'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { cleanSeatText } from '../store/useStadiumStore'

describe('stripes (phase 27, step 3)', () => {
  const columns: SeatPattern = { kind: 'columns', colors: ['#000000', '#ffffff'], band: 3 }
  const diagonal: SeatPattern = { kind: 'diagonal', colors: ['#000000', '#ffffff', '#ff0000'], band: 2 }

  it('vertical stripes: band seats per color, the same in every row', () => {
    expect([0, 1, 2, 3, 5, 6].map((lane) => patternIndex(columns, 0, 0, 0, 0, lane))).toEqual([0, 0, 0, 1, 1, 0])
    expect(patternIndex(columns, 7, 0, 0, 0, 4)).toBe(patternIndex(columns, 0, 0, 0, 0, 4))
  })

  it('diagonal stripes: each row moves one seat', () => {
    expect(patternIndex(diagonal, 1, 0, 0, 0, 0)).toBe(patternIndex(diagonal, 0, 0, 0, 0, 1))
    expect([0, 2, 4].map((lane) => patternIndex(diagonal, 0, 0, 0, 0, lane))).toEqual([0, 1, 2])
  })

  it('lanes line up from row to row on a straight side, and fan out with a corner', () => {
    const spec = createLargeStadiumSpec()
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    for (const placement of [{ kind: 'side', side: 'north' } as const, { kind: 'corner', corner: 'ne' } as const]) {
      const own = tierAt(tier, placement)
      const [group] = planSeatGroups(own, sectionPlan(placement, layout, spec.field))
      // Seats with the same lane in the first and the last row sit on the same line out from the field.
      const angleOf = (i: number) => Math.atan2(group.matrices[i * 16 + 12], group.matrices[i * 16 + 14])
      const firstOf = (row: number, lane: number) => [...group.tags.row].findIndex((r, i) => r === row && group.tags.lane[i] === lane)
      const last = own.rows - 1
      const lane = group.tags.lane[[...group.tags.row].findIndex((r) => r === last) + 10]
      const a = firstOf(0, lane)
      const b = firstOf(last, lane)
      expect(a).toBeGreaterThanOrEqual(0)
      if (placement.kind === 'side') expect(Math.abs(group.matrices[a * 16 + 12] - group.matrices[b * 16 + 12])).toBeLessThan(0.6)
      else expect(Math.abs(angleOf(a) - angleOf(b))).toBeLessThan(0.05)
    }
  })

  it('the new patterns are valid and do not change the capacity', () => {
    const spec = createDefaultSpec()
    const striped = { ...spec, tiers: spec.tiers.map((t) => ({ ...t, seatPattern: columns })) }
    expect(stadiumSpecSchema.safeParse(striped).success).toBe(true)
    expect(computeCapacity(striped)).toBe(computeCapacity(spec))
  })
})

describe('seat text (phase 27, step 3)', () => {
  const spec = createLargeStadiumSpec()
  const layout = resolvePlanLayout(spec)
  const east = { kind: 'side', side: 'east' } as const
  const tier = tierAt(resolveTiers(spec.tiers)[0], east)
  const maxWidth = seatTextMaxWidth(tier, sectionPlan(east, layout, spec.field))

  it('a short text takes every row but one at each end, centered on the side', () => {
    const frame = seatTextFrame(tier, roughTextAspect('RIBEIRA'), maxWidth)!
    expect(frame.firstRow).toBe(MOSAIC_ROW_MARGIN)
    expect(frame.lastRow).toBe(tier.rows - 1 - MOSAIC_ROW_MARGIN)
    expect(frame.width).toBeLessThanOrEqual(maxWidth)
  })

  it('a long text gets lower letters (fewer rows, centered) to fit the side', () => {
    const short = seatTextFrame(tier, roughTextAspect('RIBEIRA'), maxWidth)!
    const long = seatTextFrame(tier, roughTextAspect('RIBEIRA 1923'), maxWidth)!
    expect(long.lastRow - long.firstRow).toBeLessThanOrEqual(short.lastRow - short.firstRow)
    expect(long.width).toBeLessThanOrEqual(maxWidth + 1e-9)
    const above = long.firstRow - MOSAIC_ROW_MARGIN
    const below = tier.rows - 1 - MOSAIC_ROW_MARGIN - long.lastRow
    expect(Math.abs(above - below)).toBeLessThanOrEqual(1)
  })

  it('too low to read: no text', () => {
    expect(seatTextFrame(tier, roughTextAspect('RIBEIRA'), 5)).toBeNull()
    expect(seatTextFrame({ ...tier, rows: MOSAIC_MIN_ROWS + 1 }, 1, 1000)).toBeNull()
  })

  it('the text is cleaned: capitals, no accents, letters, digits and spaces, at most 12', () => {
    expect(cleanSeatText('São  Paulo-1923!')).toBe('SAO PAULO192')
    expect(cleanSeatText('  ação')).toBe('ACAO')
  })

  it('schema: valid text, never in the section of the crest mosaic; share link round trip', () => {
    const plain = createDefaultSpec()
    const withText = { ...plain, seatText: { text: 'RIBEIRA 1923', side: 'east' as const, tier: 0 as const } }
    expect(stadiumSpecSchema.safeParse(withText).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...plain, seatText: { text: 'abc', side: 'east', tier: 0 } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...plain, seatText: { text: 'A'.repeat(13), side: 'east', tier: 0 } }).success).toBe(false)
    const clash = { ...withText, crest: { shape: 'shield' as const, pattern: 'plain' as const, initials: 'CR', symbol: 'none' as const, seats: { side: 'east' as const, tier: 0 as const } } }
    expect(stadiumSpecSchema.safeParse(clash).success).toBe(false)
    const back = specFromLinkData(specToLinkData(withText))
    expect(back.ok && back.spec.seatText).toEqual(withText.seatText)
    expect(computeCapacity(withText)).toBe(computeCapacity(plain))
  })
})
