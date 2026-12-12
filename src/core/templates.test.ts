import { describe, expect, it } from 'vitest'
import { benchIssues, withFittedBenches } from './benches'
import { computeCapacity } from './capacity'
import { buildFloodlights, floodlightBlocker, floodlightTowersBlocker, lightBarsBlocker } from './floodlights'
import { haloBlocker } from './halo'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { resolveTiers } from './tierLayout'
import { stadiumSpecSchema } from './spec'
import { createFromTemplate, STADIUM_TEMPLATES, type TemplateId } from './templates'

/** Seats each template is meant to have (the list in the panel shows the real number). */
const CAPACITY: Record<TemplateId, [number, number]> = {
  'oval-cauldron': [38000, 52000],
  'compact-arena': [15000, 25000],
  'classic-columns': [22000, 36000],
  'modern-arena': [52000, 66000],
  olympic: [40000, 56000],
  desert: [28000, 42000],
  'd-stand': [32000, 46000],
  cove: [30000, 50000],
}

describe('stadium templates', () => {
  it('eight templates with unique ids and names', () => {
    expect(STADIUM_TEMPLATES).toHaveLength(8)
    expect(new Set(STADIUM_TEMPLATES.map((t) => t.id)).size).toBe(8)
    expect(new Set(STADIUM_TEMPLATES.map((t) => t.name)).size).toBe(8)
  })

  it('each call gives a fresh copy', () => {
    const a = createFromTemplate('modern-arena')
    a.tiers[0].rows = 1
    expect(createFromTemplate('modern-arena').tiers[0].rows).not.toBe(1)
  })

  for (const template of STADIUM_TEMPLATES) {
    describe(template.name, () => {
      const spec = template.create()

      it('passes the validation of a file or a link', () => {
        const result = stadiumSpecSchema.safeParse(spec)
        expect(result.error?.issues ?? []).toEqual([])
      })

      it('nothing is taken away by the automatic rules', () => {
        expect(benchIssues(spec)).toEqual([])
        expect(withFittedBenches(spec).spec.benches).toEqual(spec.benches)
        const kind = spec.lighting?.floodlights
        if (kind === 'towers') expect(floodlightTowersBlocker(spec)).toBeNull()
        if (kind === 'bars') expect(lightBarsBlocker(spec)).toBeNull()
        if (kind === 'roof-edge' || kind === 'ring') expect(floodlightBlocker(spec)).toBeNull()
        if (spec.screens?.positions.includes('halo')) expect(haloBlocker(spec)).toBeNull()
        if (kind) expect(buildFloodlights(spec).sources.length).toBeGreaterThan(0)
        if (spec.roof.coverage !== 'none' || spec.roof.sectionCoverage) {
          expect(stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec)).length).toBeGreaterThan(0)
        }
      })

      it('seats in the announced range, below the 60 fps test stadium', () => {
        const seats = computeCapacity(spec)
        const [min, max] = CAPACITY[template.id]
        expect(seats).toBeGreaterThanOrEqual(min)
        expect(seats).toBeLessThanOrEqual(max)
        expect(seats).toBeLessThan(70000)
      })

      it('survives a share link', () => {
        const result = specFromLinkData(specToLinkData(spec))
        expect(result.ok && result.spec).toEqual(spec)
      })
    })
  }
})
