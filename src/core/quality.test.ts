import { describe, expect, it } from 'vitest'
import { DEFAULT_QUALITY, LOW_FPS, lowerQuality, parseQuality, QUALITY, QUALITY_LEVELS, shouldSuggestLowerQuality } from './quality'

describe('quality levels', () => {
  it('each level draws no more than the next one up', () => {
    for (let i = 0; i < QUALITY_LEVELS.length - 1; i++) {
      const a = QUALITY[QUALITY_LEVELS[i]]
      const b = QUALITY[QUALITY_LEVELS[i + 1]]
      expect(a.dpr[1]).toBeLessThanOrEqual(b.dpr[1])
      for (const key of ['glow', 'lightPerSource', 'ledDots'] as const) expect(Number(a[key])).toBeLessThanOrEqual(Number(b[key]))
      expect(Number(a.simpleSeats)).toBeGreaterThanOrEqual(Number(b.simpleSeats))
    }
  })

  it('high is what the app drew before (dpr up to 1.5, CLAUDE.md)', () => {
    expect(QUALITY.high.dpr).toEqual([1, 1.5])
    expect(DEFAULT_QUALITY).toBe('high')
  })

  it('lower levels and stored values', () => {
    expect(lowerQuality('high')).toBe('medium')
    expect(lowerQuality('medium')).toBe('low')
    expect(lowerQuality('low')).toBeNull()
    expect(parseQuality('low')).toBe('low')
    expect(parseQuality(null)).toBe(DEFAULT_QUALITY)
    expect(parseQuality('ultra')).toBe(DEFAULT_QUALITY)
  })
})

describe('suggesting a lower quality', () => {
  it('only after two slow measurements in a row, and never at the lowest level', () => {
    expect(shouldSuggestLowerQuality([LOW_FPS - 5], 'high')).toBe(false)
    expect(shouldSuggestLowerQuality([LOW_FPS - 5, LOW_FPS + 10], 'high')).toBe(false)
    expect(shouldSuggestLowerQuality([60, LOW_FPS - 5, LOW_FPS - 1], 'high')).toBe(true)
    expect(shouldSuggestLowerQuality([20, 20], 'medium')).toBe(true)
    expect(shouldSuggestLowerQuality([20, 20], 'low')).toBe(false)
    expect(shouldSuggestLowerQuality([LOW_FPS, LOW_FPS], 'high')).toBe(false)
  })
})
