import { describe, expect, it } from 'vitest'
import { atlasGrid, easeSpeed, edgeSpan, flatCopies, flatRowX, flingSpeed, MAX_FLING, mod, rotate, rowAt, rowShift } from './marqueeMath'

describe('marquee rows', () => {
  it('mod is never negative', () => {
    expect(mod(-1, 5)).toBe(4)
    expect(mod(7, 5)).toBe(2)
  })

  it('each row starts at a different picture of the same list', () => {
    expect(rotate([1, 2, 3, 4], 1)).toEqual([2, 3, 4, 1])
    expect(rotate([], 3)).toEqual([])
    expect([0, 1, 2].map((row) => rowShift(6, row, 3))).toEqual([0, 2, 4])
    expect([0, 1, 2].map((row) => rowShift(12, row, 3))).toEqual([0, 4, 8])
  })

  it('the atlas is nearly square and holds every picture', () => {
    expect(atlasGrid(12)).toEqual({ cols: 4, rows: 3 })
    expect(atlasGrid(1)).toEqual({ cols: 1, rows: 1 })
    expect(atlasGrid(0)).toEqual({ cols: 1, rows: 1 })
    const { cols, rows } = atlasGrid(13)
    expect(cols * rows).toBeGreaterThanOrEqual(13)
  })

  it('phones keep a clear middle: the melt is measured against at least 300 px', () => {
    expect(edgeSpan(1400)).toBe(700)
    expect(edgeSpan(360)).toBe(300)
  })

  it('in the simple version the card at pos sits in the middle, and the copies cover the screen', () => {
    const [width, cardWidth, step, count] = [1400, 360, 388, 12]
    for (const pos of [0, 3.5, 11, -2]) {
      const x = flatRowX(width, cardWidth, step, pos, count)
      const middle = x + (mod(pos, count) + (Math.ceil(width / (2 * count * step)) + 1) * count) * step + cardWidth / 2
      expect(middle).toBeCloseTo(width / 2)
      expect(x).toBeLessThanOrEqual(0)
      expect(x + flatCopies(width, step, count) * count * step).toBeGreaterThanOrEqual(width)
    }
  })

  it('the row under the pointer, clamped to the rows that exist', () => {
    expect(rowAt(0, 298, 3)).toBe(1)
    expect(rowAt(-200, 298, 3)).toBe(0)
    expect(rowAt(200, 298, 3)).toBe(2)
    expect(rowAt(-5000, 298, 3)).toBe(0)
    expect(rowAt(5000, 298, 3)).toBe(2)
  })

  it('a throw keeps the pointer speed, against the drag, never faster than the limit', () => {
    expect(flingSpeed(0.388, 388)).toBeCloseTo(-1)
    expect(flingSpeed(-100, 388)).toBe(MAX_FLING)
    expect(flingSpeed(100, 388)).toBe(-MAX_FLING)
  })

  it('after a throw the speed eases back to the drift, without jumping', () => {
    const next = easeSpeed(10, 0.1, 1 / 60)
    expect(next).toBeLessThan(10)
    expect(next).toBeGreaterThan(0.1)
    expect(easeSpeed(10, 0.1, 100)).toBeCloseTo(0.1)
  })
})
