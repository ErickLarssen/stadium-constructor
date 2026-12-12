// Phase 27 is done when the five requests of the user tests work together on the large stadium and
// drawn seats + people standing = capacity (ROADMAP).
import { describe, expect, it } from 'vitest'
import { computePlaces } from './capacity'
import { checkFeasibility } from './feasibility'
import { fitToNorms } from './normFix'
import { legPointAt, legRow, rowPieces, sectionAisleRules } from './rowLayout'
import { sectionRowGaps } from './rowGaps'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, legLength, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { sideCrests } from './sideCrests'
import { stadiumSpecSchema, type StadiumSpec } from './spec'
import { signTexts } from './stadiumSign'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { vomitoryBand } from './vomitoryGeometry'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'

/** The large stadium (rounded, no track) with everything of phase 27 on. */
function everything(): StadiumSpec {
  const base = createLargeStadiumSpec()
  const side = (s: { placement: { kind: string; side?: string } }, name: string) => s.placement.kind === 'side' && s.placement.side === name
  return {
    ...base,
    layout: { ...base.layout, shape: 'rounded', track: { ...base.layout.track, enabled: false } },
    tiers: base.tiers.map((tier) => {
      if (tier.level === 1) {
        return { ...tier, broadcast: { booths: 10 }, seatPattern: { kind: 'diagonal' as const, colors: ['#1e5aa8', '#ffffff'], band: 3 } }
      }
      if (tier.level !== 0) return tier
      return {
        ...tier,
        sections: tier.sections.map((s) =>
          side(s, 'west') ? { ...s, tribune: { width: 20 } } : side(s, 'east') ? { ...s, seating: 'vip' as const } : side(s, 'north') ? { ...s, seating: 'standing' as const } : s,
        ),
      }
    }),
    standFinish: { concrete: '#8a8a8a', parapet: '#123456', railing: 'glass' },
    seatText: { text: 'RIBEIRA 1923', side: 'south', tier: 0 },
    sign: { sides: 'all', textColor: '#ffcc00', background: '#15171a', texts: { east: 'Cervejaria do Vale' } },
    crest: { shape: 'shield', pattern: 'plain', initials: 'CR', symbol: 'none', goalEnds: true, sides: true },
  }
}

describe('phase 27 done: everything together on the large stadium', () => {
  const spec = everything()

  it('valid, and the share link gives it back the same', () => {
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    const back = specFromLinkData(specToLinkData(spec))
    expect(back.ok && back.spec).toEqual(spec)
  })

  it('drawn seats + people standing = capacity', () => {
    const layout = resolvePlanLayout(spec)
    let drawn = 0
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (isSectionBuilt(section, layout)) drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout, section).length / MATRIX_SIZE
      }
    }
    const places = computePlaces(spec)
    expect(places.standing).toBeGreaterThan(0)
    expect(drawn).toBe(places.seats)
  })

  it('the aisles stay in line from row to row on every side (booths, tribune, VIP, standing)', () => {
    const layout = resolvePlanLayout(spec)
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (section.placement.kind !== 'side' || !isSectionBuilt(section, layout)) continue
        const own = tierAt(tier, section.placement)
        const plan = sectionPlan(section.placement, layout, spec.field)
        const seating = { ...section, gaps: sectionRowGaps(own, section.placement) }
        const rules = sectionAisleRules(own, plan, section)
        let front: number[] | null = null
        for (let k = 0; k < own.rows; k++) {
          const d = own.setback + (k + 0.5) * own.rowDepth
          const xs = rowPieces(plan, seating, d, rules, own.aisleEvery, vomitoryBand(own)).flatMap((piece) =>
            legRow(legLength(piece.leg), piece.seatWidth, own.aisleEvery, piece.rule).aisles.map((s) => legPointAt(piece.leg, s).x),
          )
          if (front) for (const x of xs) expect(Math.min(...front.map((f) => Math.abs(f - x)))).toBeLessThan(0.1)
          front = xs
        }
      }
    }
  })

  it('the parts are all there: side crests, a sign per side, the text', () => {
    expect(sideCrests(spec).length).toBeGreaterThan(0)
    expect(signTexts(spec).map((e) => e.side).sort()).toEqual(['east', 'north', 'south', 'west'])
  })

  it('"Ajustar às normas" leaves no fixable warning and keeps colors, texts and finish', () => {
    const fit = fitToNorms(spec)
    const fixable = new Set(['row-depth', 'aisles', 'runoff', 'slope', 'standing-slope', 'viewing-distance'])
    for (const left of checkFeasibility(fit.spec).filter((r) => r.level === 'warning')) {
      // Only what has no automatic fix can stay (e.g. a standing corner).
      expect(fixable.has(left.id) && left.id !== 'standing-slope').toBe(false)
    }
    expect(fit.spec.standFinish).toEqual(spec.standFinish)
    expect(fit.spec.seatText).toEqual(spec.seatText)
    expect(fit.spec.sign).toEqual(spec.sign)
    expect(fit.spec.crest).toEqual(spec.crest)
  })
})
