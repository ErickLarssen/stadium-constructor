// Phase 27, step 7: "Ajustar às normas".
import { describe, expect, it } from 'vitest'
import { checkFeasibility, FEASIBILITY, steepestRiser } from './feasibility'
import { fitToNorms } from './normFix'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { STADIUM_TEMPLATES, createFromTemplate } from './templates'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { stepAngleDegrees } from './tierLimits'

const warnings = (spec: StadiumSpec) => checkFeasibility(spec).filter((r) => r.level === 'warning')

describe('"Ajustar às normas" (phase 27, step 7)', () => {
  it('row depth, aisles and runoff go exactly to the limit; the rest stays', () => {
    const base = createDefaultSpec()
    const spec: StadiumSpec = {
      ...base,
      field: { ...base.field, runoff: 1 },
      tiers: base.tiers.map((t) => ({ ...t, rowDepth: 0.7, aisleEvery: 36 })),
    }
    const fit = fitToNorms(spec)
    expect(fit.spec.field.runoff).toBe(FEASIBILITY.minRunoff)
    for (const tier of fit.spec.tiers) {
      expect(tier.rowDepth).toBe(FEASIBILITY.minRowDepth)
      expect(tier.aisleEvery).toBe(FEASIBILITY.maxSeatsBetweenAisles)
    }
    expect(fit.spec.tiers[0].rows).toBe(spec.tiers[0].rows)
    expect(fit.spec.field.length).toBe(spec.field.length)
    expect(fit.changes.map((c) => c.rule).sort()).toEqual(['aisles', 'row-depth', 'runoff'])
    expect(fit.left).toEqual([])
  })

  it('a stand steeper than 34° is lowered to 34° (not flatter than needed)', () => {
    const base = createDefaultSpec()
    const spec: StadiumSpec = { ...base, tiers: base.tiers.map((t) => ({ ...t, rake: 'constant' as const, riserHeight: 0.7, topRiserHeight: 0.7 })) }
    const fit = fitToNorms(spec)
    const tier = resolveTiers(fit.spec.tiers)[0]
    const angle = stepAngleDegrees(steepestRiser(tier), tier.rowDepth)
    expect(angle).toBeLessThanOrEqual(FEASIBILITY.maxSlopeDegrees)
    // One cm more would pass the limit.
    expect(stepAngleDegrees(tier.riserHeight + 0.01, tier.rowDepth)).toBeGreaterThan(FEASIBILITY.maxSlopeDegrees)
    expect(warnings(fit.spec).some((r) => r.id === 'slope')).toBe(false)
  })

  it('a standing side steeper than 25° gets steps of its own at 25°; the other sides stay', () => {
    const big = createLargeStadiumSpec()
    const spec: StadiumSpec = {
      ...big,
      tiers: big.tiers.map((t) =>
        t.level !== 0 ? t : { ...t, sections: t.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'north' ? { ...s, seating: 'standing' as const } : s)) },
      ),
    }
    expect(warnings(spec).some((r) => r.id === 'standing-slope')).toBe(true)
    const fit = fitToNorms(spec)
    const tier = resolveTiers(fit.spec.tiers)[0]
    const north = tierAt(tier, { kind: 'side', side: 'north' })
    expect(stepAngleDegrees(steepestRiser(north), north.rowDepth)).toBeLessThanOrEqual(FEASIBILITY.maxStandingSlopeDegrees + 1e-6)
    expect(tierAt(tier, { kind: 'side', side: 'east' })).toBe(tier)
    expect(warnings(fit.spec).some((r) => r.id === 'standing-slope')).toBe(false)
  })

  it('seats too far: the fewest rows taken so the farthest seat is within 190 m', () => {
    const big = createLargeStadiumSpec()
    const spec: StadiumSpec = { ...big, tiers: big.tiers.map((t) => (t.level === 2 ? { ...t, rows: 60 } : t)) }
    expect(warnings(spec).some((r) => r.id === 'viewing-distance')).toBe(true)
    const fit = fitToNorms(spec)
    const change = fit.changes.find((c) => c.rule === 'viewing-distance')!
    expect(change.to).toBeLessThan(60)
    expect(warnings(fit.spec).some((r) => r.id === 'viewing-distance')).toBe(false)
    // One row more would be too far again.
    const oneMore = { ...fit.spec, tiers: fit.spec.tiers.map((t) => (t.level === 2 ? { ...t, rows: change.to + 1 } : t)) }
    expect(warnings(oneMore).some((r) => r.id === 'viewing-distance')).toBe(true)
  })

  it('seats too far in two tiers: rows come off the highest tier first, and every seat ends within 190 m', () => {
    const big = createLargeStadiumSpec()
    const tooFar = warnings(big).filter((r) => r.id === 'viewing-distance')
    if (tooFar.length > 0) {
      const fit = fitToNorms(big)
      expect(warnings(fit.spec).some((r) => r.id === 'viewing-distance')).toBe(false)
      const top = Math.max(...big.tiers.map((t) => t.level))
      expect(fit.changes.find((c) => c.rule === 'viewing-distance')?.tierLevel).toBe(top)
    }
  })

  it('nothing changes when there is nothing to fix (every template)', () => {
    for (const template of STADIUM_TEMPLATES) {
      const spec = createFromTemplate(template.id)
      const fit = fitToNorms(spec)
      if (warnings(spec).length === 0) {
        expect(fit.changes).toEqual([])
        expect(fit.spec).toBe(spec)
      }
    }
  })
})
