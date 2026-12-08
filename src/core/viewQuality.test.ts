import { describe, expect, it } from 'vitest'
import { hexToLinear } from './seatPattern'
import { sectionSeatGroups } from './seatLayout'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec } from './spec'
import { sectionTransform } from './standGeometry'
import { resolveTiers } from './tierLayout'
import { rowCValues, VIEW_CLASS_COLORS, viewClass, viewQualityColors } from './viewQuality'

const lowerTier = () => createDefaultSpec().tiers[0] // constant rake: 25 rows of 0.8 x 0.4, setback 8, base 1

describe('rowCValues', () => {
  it('the first row has nobody in front', () => {
    expect(rowCValues(lowerTier())[0]).toBe(Number.POSITIVE_INFINITY)
  })

  it.each([60, 90, 120])('a "Pela visão" tier of %i mm measures exactly that in every row', (cValue) => {
    const values = rowCValues({ ...lowerTier(), rake: 'cvalue', cValue })
    for (const value of values.slice(1)) expect(value).toBeCloseTo(cValue, 6)
  })

  it('a constant rake gives a worse view toward the back (C falls row after row)', () => {
    const values = rowCValues(lowerTier()).slice(1)
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThan(values[i - 1])
  })
})

describe('viewClass', () => {
  it('uses the C value close to the field', () => {
    expect(viewClass(120, 100)).toBe(3)
    expect(viewClass(119, 100)).toBe(2)
    expect(viewClass(90, 100)).toBe(2)
    expect(viewClass(89, 100)).toBe(1)
    expect(viewClass(60, 100)).toBe(1)
    expect(viewClass(59, 100)).toBe(0)
  })

  it('between 150 and 190 m is at most "aceitável"; beyond 190 m is out of the norm', () => {
    expect(viewClass(150, 150)).toBe(3)
    expect(viewClass(150, 151)).toBe(1)
    expect(viewClass(150, 190)).toBe(1)
    expect(viewClass(150, 191)).toBe(0)
  })

  it('the first row (no one in front) goes by distance only', () => {
    expect(viewClass(Number.POSITIVE_INFINITY, 100)).toBe(3)
    expect(viewClass(Number.POSITIVE_INFINITY, 200)).toBe(0)
  })

  it('a C value rake of 120 mm is "ótima" even with rounding', () => {
    expect(viewClass(119.9999999, 100)).toBe(3)
  })
})

describe('viewQualityColors', () => {
  it('paints every seat with the color of its class', () => {
    const spec = createDefaultSpec()
    const [tier] = resolveTiers(spec.tiers)
    const placement = { kind: 'side', side: 'west' } as const
    const [group] = sectionSeatGroups(placement, tier, spec.field, resolvePlanLayout(spec))
    const colors = viewQualityColors(group.matrices, group.tags, rowCValues(tier), sectionTransform(placement, spec.field), spec.field)
    const count = group.tags.row.length
    expect(colors).toHaveLength(count * 3)
    const palette = VIEW_CLASS_COLORS.map((hex) => Array.from(new Float32Array(hexToLinear(hex))).join())
    for (let i = 0; i < count; i++) expect(palette).toContain(Array.from(colors.slice(i * 3, i * 3 + 3)).join())
  })

  it('a front-row seat of the default stadium is "ótima", a back-row seat is worse', () => {
    const spec = createDefaultSpec()
    const [tier] = resolveTiers(spec.tiers)
    const placement = { kind: 'side', side: 'west' } as const
    const [group] = sectionSeatGroups(placement, tier, spec.field, resolvePlanLayout(spec))
    const colors = viewQualityColors(group.matrices, group.tags, rowCValues(tier), sectionTransform(placement, spec.field), spec.field)
    const best = Array.from(new Float32Array(hexToLinear(VIEW_CLASS_COLORS[3]))).join()
    const front = group.tags.row.indexOf(0)
    const back = group.tags.row.lastIndexOf(tier.rows - 1)
    expect(Array.from(colors.slice(front * 3, front * 3 + 3)).join()).toBe(best)
    expect(Array.from(colors.slice(back * 3, back * 3 + 3)).join()).not.toBe(best)
  })
})
