import { describe, expect, it } from 'vitest'
import { DETAIL_SIZE, DETAIL_TILE_METERS, ENVIRONMENT_LOOK, environmentTime, detailColorPixels, detailRoughnessPixels, detailTexture, type DetailKind, SURFACES, type SurfaceKind } from './materials'

const KINDS: DetailKind[] = ['concrete', 'asphalt', 'membrane']
const mean = (a: ArrayLike<number>) => Array.from(a).reduce((s, v) => s + v, 0) / a.length

describe('surface materials (phase 38, step 1)', () => {
  it('metals are fully metallic, the rest not at all (REFERENCIAS §7)', () => {
    for (const [kind, look] of Object.entries(SURFACES) as [SurfaceKind, (typeof SURFACES)[SurfaceKind]][]) {
      expect([0, 1], kind).toContain(look.metalness)
      expect(look.roughness, kind).toBeGreaterThanOrEqual(0)
      expect(look.roughness, kind).toBeLessThanOrEqual(1)
      if (look.albedo !== null) expect(look.albedo, kind).toBeLessThanOrEqual(1)
    }
    expect(SURFACES.steel.metalness).toBe(1)
  })

  it('the measured and published values (REFERENCIAS §7)', () => {
    expect(SURFACES.concrete.albedo).toBe(0.51)
    expect(SURFACES.asphalt.albedo).toBe(0.043)
    expect(SURFACES.tyre.albedo).toBe(0.023)
    // Plastic between glossy 0.1 and matte 0.4; clear glass near 0.
    expect(SURFACES.seatPlastic.roughness).toBeGreaterThanOrEqual(0.1)
    expect(SURFACES.seatPlastic.roughness).toBeLessThanOrEqual(0.4)
    expect(SURFACES.glass.roughness).toBeLessThan(0.1)
    expect(SURFACES.carPaint.clearcoat).toBe(1)
  })
})

describe('detail textures made by code', () => {
  it('one value per pixel, centered on 128, with real contrast', () => {
    for (const kind of KINDS) {
      const t = detailTexture(kind)
      expect(t.length, kind).toBe(DETAIL_SIZE * DETAIL_SIZE)
      expect(Math.abs(mean(t) - 128), kind).toBeLessThan(3)
      expect(Math.max(...t) - Math.min(...t), kind).toBeGreaterThan(60)
    }
  })

  it('the same kind and seed give the same pixels; another seed, others', () => {
    for (const kind of KINDS) {
      expect(detailTexture(kind, 64, 3)).toEqual(detailTexture(kind, 64, 3))
      expect(detailTexture(kind, 64, 3)).not.toEqual(detailTexture(kind, 64, 4))
    }
  })

  it('tiles without a seam: the last column is close to the first, as neighbors are', () => {
    // The soft part of concrete (no pores) and the membrane weave repeat across the edges.
    const size = 128
    const t = detailTexture('membrane', size, 2)
    let edge = 0
    let inside = 0
    for (let y = 0; y < size; y++) {
      edge += Math.abs(t[y * size + size - 1] - t[y * size])
      inside += Math.abs(t[y * size + size / 2] - t[y * size + size / 2 + 1])
    }
    expect(edge).toBeLessThan(inside * 1.5)
  })

  it('asphalt has light stones, concrete has dark pores', () => {
    const asphalt = detailTexture('asphalt')
    expect(Array.from(asphalt).filter((v) => v > 220).length).toBeGreaterThan(DETAIL_SIZE * DETAIL_SIZE * 0.01)
    const concrete = detailTexture('concrete')
    expect(Math.min(...concrete)).toBeLessThan(60)
  })

  it('color pixels average 1 - strength/2 of white; roughness pixels stay around the roughness', () => {
    const t = detailTexture('concrete')
    const color = detailColorPixels(t, 0.4)
    const reds = color.filter((_, i) => i % 4 === 0)
    expect(mean(reds) / 255).toBeCloseTo(0.8, 1)
    expect(color.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true)
    const rough = detailRoughnessPixels(t, 0.9)
    const greens = rough.filter((_, i) => i % 4 === 1)
    expect(mean(greens) / 255).toBeCloseTo(0.9, 1)
    expect(Math.max(...greens)).toBeLessThanOrEqual(255)
  })
})

describe('surroundings for reflections (step 2)', () => {
  it('sunset wins over night, night over day', () => {
    expect(environmentTime(false, false)).toBe('day')
    expect(environmentTime(true, false)).toBe('night')
    expect(environmentTime(true, true)).toBe('sunset')
  })

  it('the night sky is darker than the day sky; every texture covers some meters', () => {
    const light = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16)
    expect(light(ENVIRONMENT_LOOK.night.zenith)).toBeLessThan(light(ENVIRONMENT_LOOK.day.zenith))
    for (const m of Object.values(DETAIL_TILE_METERS)) expect(m).toBeGreaterThan(0)
  })
})
