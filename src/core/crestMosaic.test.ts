import { describe, expect, it } from 'vitest'
import { MOSAIC_MIN_ROWS, MOSAIC_ROW_MARGIN, mosaicAisles, mosaicFrame, opaqueSpan, type MosaicPicture, mosaicPoint, mosaicTiers, paintCrestMosaic, snapToAisles } from './crestMosaic'
import { sectionAisleStairs } from './aisleStairs'
import { MATRIX_SIZE, sectionSeatGroups } from './seatLayout'
import { hexToLinear, seatColors } from './seatPattern'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'

const RED = hexToLinear('#ff0000')
const BLUE = hexToLinear('#0000ff')
const GREEN = hexToLinear('#00ff00')
const GREY = '#808080'

/** A test picture: left half red, right half blue, except the top quarter green; a transparent middle column. */
function testPicture(size = 64): MosaicPicture {
  const data = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4
      const color = y < size / 4 ? [0, 255, 0] : x < size / 2 ? [255, 0, 0] : [0, 0, 255]
      data.set([...color, Math.abs(x - size / 2 + 0.5) < 2 ? 0 : 255], at)
    }
  }
  return { width: size, height: size, data }
}

const close = (a: ArrayLike<number>, b: readonly number[]) => [0, 1, 2].every((k) => Math.abs(a[k] - b[k]) < 1e-6)

describe('crest made of seats', () => {
  it('frame: all rows but one at each end, as wide as tall; too shallow: none', () => {
    const tier = createLargeStadiumSpec().tiers[0]
    const frame = mosaicFrame(tier)!
    expect(frame.firstRow).toBe(MOSAIC_ROW_MARGIN)
    expect(frame.lastRow).toBe(tier.rows - 1 - MOSAIC_ROW_MARGIN)
    expect(frame.width).toBeGreaterThan((frame.lastRow - frame.firstRow + 1) * tier.rowDepth - 1e-9)
    expect(mosaicFrame({ ...tier, rows: MOSAIC_MIN_ROWS + 2 * MOSAIC_ROW_MARGIN - 1 })).toBeNull()
  })

  it('point: centered on the section, top of the crest in the back rows, its right to local -x', () => {
    const frame = { firstRow: 1, lastRow: 20, width: 20 }
    expect(mosaicPoint(frame, 0, 1)![0]).toBeCloseTo(0.5)
    expect(mosaicPoint(frame, 0, 20)![1]).toBeLessThan(0.05)
    expect(mosaicPoint(frame, 0, 1)![1]).toBeGreaterThan(0.95)
    expect(mosaicPoint(frame, -9, 5)![0]).toBeGreaterThan(0.9)
    expect(mosaicPoint(frame, 9, 5)![0]).toBeLessThan(0.1)
    expect(mosaicPoint(frame, 11, 5)).toBeNull()
    expect(mosaicPoint(frame, 0, 0)).toBeNull()
    expect(mosaicPoint(frame, 0, 21)).toBeNull()
  })

  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
    for (const side of ['east', 'north'] as const) {
      it(`${shape}, ${side}: the crest fits the section; seats get the picture's colors, the others keep theirs`, () => {
        const base = createLargeStadiumSpec()
        const spec = { ...base, layout: { ...base.layout, shape } }
        const layout = resolvePlanLayout(spec)
        const tier = resolveTiers(spec.tiers)[0]
        const placement: SectionPlacement = { kind: 'side', side }
        const frame = mosaicFrame(tier)!
        const groups = sectionSeatGroups(placement, tier, spec.field, layout)
        // The section is longer than the crest, at its front row.
        const front = sectionPlan(placement, layout, spec.field).path(tier.setback)
        const xs = front.map(([x]) => x)
        if (side === 'east') expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(frame.width)
        let painted = 0
        for (const group of groups) {
          const colors = seatColors(group.tags, { base: GREY, ownColor: false, tribune: GREY, seed: 's' })
          const before = colors.slice()
          paintCrestMosaic(colors, group.matrices, group.tags, frame, testPicture())
          for (let i = 0; i < group.tags.row.length; i++) {
            const x = group.matrices[i * MATRIX_SIZE + 12]
            const spot = mosaicPoint(frame, x, group.tags.row[i])
            const color = colors.subarray(i * 3, i * 3 + 3)
            if (!spot) {
              expect(close(color, Array.from(before.subarray(i * 3, i * 3 + 3)))).toBe(true)
              continue
            }
            if (Math.abs(spot[0] - 0.5) < 0.05) continue
            painted++
            // Seen from the field, the left of the crest (red) is at local +x; its top (green) in the back rows.
            if (spot[1] < 0.24) expect(close(color, GREEN)).toBe(true)
            else if (spot[1] > 0.26) expect(close(color, x > 0 ? RED : BLUE)).toBe(true)
          }
        }
        expect(painted).toBeGreaterThan(100)
      })
    }
  }

  it('the tribuna de honra keeps its color', () => {
    const spec = createLargeStadiumSpec()
    const tier = resolveTiers(spec.tiers)[0]
    const placement: SectionPlacement = { kind: 'side', side: 'east' }
    const groups = sectionSeatGroups(placement, tier, spec.field, resolvePlanLayout(spec), { tribune: { width: 30 } })
    let tribune = 0
    for (const group of groups) {
      const colors = seatColors(group.tags, { base: GREY, ownColor: false, tribune: '#123456', seed: 's' })
      paintCrestMosaic(colors, group.matrices, group.tags, mosaicFrame(tier)!, testPicture())
      for (let i = 0; i < group.tags.row.length; i++) {
        if (!group.tags.tribune[i]) continue
        tribune++
        expect(close(colors.subarray(i * 3, i * 3 + 3), hexToLinear('#123456'))).toBe(true)
      }
    }
    expect(tribune).toBeGreaterThan(0)
  })

  it('tiers that can have it: built on that side and deep enough', () => {
    const spec = createLargeStadiumSpec()
    expect(mosaicTiers(spec, 'east')).toEqual(spec.tiers.map((t) => t.level).sort())
    const noEast = {
      ...spec,
      tiers: spec.tiers.map((t) =>
        t.level === 0 ? { ...t, sections: t.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'east' ? { ...s, enabled: false } : s)) } : t,
      ),
    }
    expect(mosaicTiers(noEast, 'east')).not.toContain(0)
  })
})

describe('crest mosaic edges on the aisle stairs (2026-12-15)', () => {
  it('puts both edges of the crest on the middle of an aisle, near the middle of the side', () => {
    const spec = createLargeStadiumSpec()
    const placement = { kind: 'side', side: 'east' } as const
    const tier = tierAt(resolveTiers(spec.tiers)[0], placement)
    const plain = mosaicFrame(tier)!
    const aisles = mosaicAisles(tier, plain, sectionAisleStairs(placement, tier, spec.field, resolvePlanLayout(spec)).nosings)
    expect(aisles.length).toBeGreaterThan(2)
    const snapped = snapToAisles(plain, aisles)
    const center = snapped.center ?? 0
    for (const edge of [center - snapped.width / 2, center + snapped.width / 2]) expect(Math.min(...aisles.map((a) => Math.abs(a - edge)))).toBeLessThan(0.01)
    // Near the middle (within one block) and near the plain width (within half a block).
    const block = aisles[1] - aisles[0]
    expect(Math.abs(center)).toBeLessThanOrEqual(block / 2)
    expect(Math.abs(snapped.width - plain.width)).toBeLessThanOrEqual(block / 2)
    // A seat at the middle of the crest reads the middle of the picture.
    expect(mosaicPoint(snapped, center, snapped.firstRow)![0]).toBeCloseTo(0.5, 9)
  })

  it('stays as it was with fewer than two aisles', () => {
    const frame = { firstRow: 1, lastRow: 10, width: 12 }
    expect(snapToAisles(frame, [])).toEqual(frame)
    expect(snapToAisles(frame, [3])).toEqual(frame)
    expect(snapToAisles({ ...frame, width: 20 }, [-9, 2, 13])).toEqual({ ...frame, width: 22, center: 2 })
  })
})

describe('the drawn part of the crest on the aisles', () => {
  it('finds the columns where the drawing is', () => {
    const data = new Uint8ClampedArray(10 * 2 * 4)
    for (const x of [2, 7]) data[(1 * 10 + x) * 4 + 3] = 255
    expect(opaqueSpan({ width: 10, height: 2, data })).toEqual([0.2, 0.8])
    expect(opaqueSpan({ width: 10, height: 2, data: new Uint8ClampedArray(80) })).toEqual([0, 1])
  })

  it('puts the edges of the drawing (not of the picture) on the aisles', () => {
    const frame = { firstRow: 1, lastRow: 10, width: 20 }
    // The drawing takes the middle 80 % of the picture, a little to the left (0.1 to 0.9 → centered; 0.05 to 0.85 → left).
    const snapped = snapToAisles(frame, [-9, 2, 13], [0.05, 0.85])
    const center = snapped.center ?? 0
    // u = 0.05 and u = 0.85 fall on the aisles at 13 and -9 (u grows toward -x).
    expect(center - (0.05 - 0.5) * snapped.width).toBeCloseTo(13, 9)
    expect(center - (0.85 - 0.5) * snapped.width).toBeCloseTo(-9, 9)
  })
})
