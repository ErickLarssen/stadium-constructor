import { describe, expect, it } from 'vitest'
import { COLOR_NAMES, colorName, hexToLab } from './colorNames'

describe('color names (phase 40)', () => {
  it('every name of the list is its own nearest name', () => {
    for (const { name, hex } of COLOR_NAMES) expect(colorName(hex)).toBe(name)
  })

  it('names common club colors the way a person would', () => {
    expect(colorName('#000000')).toBe('preto')
    expect(colorName('#fefefe')).toBe('branco')
    expect(colorName('#ff0000')).toBe('vermelho')
    expect(colorName('#7a1f3d')).toBe('vermelho-grená')
    expect(colorName('#1d3461')).toBe('azul-marinho')
    expect(colorName('#1f7a3e')).toBe('verde-bandeira')
    expect(colorName('#f5c400')).toBe('amarelo')
    expect(colorName('#5b2a86')).toBe('roxo')
    // Short hex works too.
    expect(colorName('#fff')).toBe('branco')
  })

  it('Lab: white is L 100, black L 0, gray has no color', () => {
    const [lw, aw, bw] = hexToLab('#ffffff')
    expect(lw).toBeCloseTo(100, 0)
    expect(Math.abs(aw)).toBeLessThan(0.5)
    expect(Math.abs(bw)).toBeLessThan(0.5)
    expect(hexToLab('#000000')[0]).toBeCloseTo(0, 5)
    const [, ag, bg] = hexToLab('#808080')
    expect(Math.hypot(ag, bg)).toBeLessThan(0.5)
  })

  it('no repeated names or colors in the list', () => {
    expect(new Set(COLOR_NAMES.map((c) => c.name)).size).toBe(COLOR_NAMES.length)
    expect(new Set(COLOR_NAMES.map((c) => c.hex)).size).toBe(COLOR_NAMES.length)
  })
})
