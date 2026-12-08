import { describe, expect, it } from 'vitest'
import { AREA_TOUCHLINE_GAP, BENCH_TOUCHLINE, DEFAULT_BENCHES, PITCH_BENCH_ROOM } from '../core/benches'
import { BENCH_FRONT } from '../core/benchGeometry'
import { createLargeStadiumSpec } from '../core/testStadiums'
import { specFromJson, specToJson } from './specJson'

describe('benches with real measures (2026-12-07)', () => {
  it('the bench is 5 m from the touchline: the dashed sides of the technical area are 4 m long', () => {
    expect(BENCH_TOUCHLINE).toBe(5)
    expect(BENCH_FRONT).toBe(BENCH_TOUCHLINE)
    expect(BENCH_FRONT - AREA_TOUCHLINE_GAP).toBe(4)
    expect(PITCH_BENCH_ROOM).toBeCloseTo(7.3)
  })

  it('an old stadium whose benches no longer fit opens without them, saying why', () => {
    const spec = createLargeStadiumSpec()
    // 6 m between the touchline and the first row: enough before (4.8 m), not now (7.3 m).
    const old = {
      ...spec,
      tiers: spec.tiers.map((tier) => (tier.level === 0 ? { ...tier, setback: 6 } : tier)),
      benches: DEFAULT_BENCHES,
    }
    const result = specFromJson(JSON.stringify(old))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.spec.benches).toBeUndefined()
    expect(result.spec.tiers[0].setback).toBe(6)
    expect(result.benchesNotice).toContain('7,3 m')
  })

  it('a stadium that fits keeps its benches and has no notice; other problems still refuse it', () => {
    const fine = { ...createLargeStadiumSpec(), benches: DEFAULT_BENCHES }
    const result = specFromJson(specToJson(fine))
    expect(result.ok && result.spec.benches).toEqual(DEFAULT_BENCHES)
    expect(result.ok && result.benchesNotice).toBeUndefined()
    const broken = { ...fine, benches: DEFAULT_BENCHES, field: { ...fine.field, length: -5 } }
    expect(specFromJson(JSON.stringify(broken))).toEqual({ ok: false, problem: 'invalid' })
  })
})
