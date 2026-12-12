import { compressToEncodedURIComponent } from 'lz-string'
import { describe, expect, it } from 'vitest'
import { specFromLinkData } from '../persistence/shareLink'
import { specFromJson } from '../persistence/specJson'
import { computeCapacity } from './capacity'
import { migrateSpec } from './migrateSpec'
import { createDefaultSpec, SPEC_VERSION, stadiumSpecSchema } from './spec'

/** The default stadium exactly as version 1 saved it (before phase 10). */
const V1_DEFAULT = {
  version: 1,
  meta: {
    stadiumName: 'Arena Nova',
    clubName: 'Esporte Clube Exemplo',
    colors: { primary: '#1e5aa8', secondary: '#ffffff', seat: '#1e5aa8' },
  },
  field: { length: 105, width: 68, runoff: 5 },
  tiers: [
    {
      id: 'tier-0',
      level: 0,
      rows: 25,
      rowDepth: 0.8,
      riserHeight: 0.4,
      baseHeight: 1,
      setback: 8,
      aisleEvery: 20,
      sections: [
        { id: 'tier-0-north', placement: { kind: 'side', side: 'north' }, enabled: true },
        { id: 'tier-0-south', placement: { kind: 'side', side: 'south' }, enabled: true, seatColor: '#c8102e' },
        { id: 'tier-0-east', placement: { kind: 'side', side: 'east' }, enabled: true },
        { id: 'tier-0-west', placement: { kind: 'side', side: 'west' }, enabled: true },
        { id: 'tier-0-ne', placement: { kind: 'corner', corner: 'ne' }, enabled: false },
        { id: 'tier-0-nw', placement: { kind: 'corner', corner: 'nw' }, enabled: false },
        { id: 'tier-0-se', placement: { kind: 'corner', corner: 'se' }, enabled: false },
        { id: 'tier-0-sw', placement: { kind: 'corner', corner: 'sw' }, enabled: false },
      ],
    },
  ],
  roof: { coverage: 'partial', style: 'flat', color: '#d9d9d9' },
}

describe('migrateSpec', () => {
  it('turns a version 1 stadium into a valid current one', () => {
    const result = stadiumSpecSchema.safeParse(migrateSpec(V1_DEFAULT))
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.version).toBe(SPEC_VERSION)
    expect(result.data.layout.shape).toBe('rounded')
    expect(result.data.layout.track.enabled).toBe(false)
    expect(result.data.tiers[0]).toMatchObject({ rake: 'constant', topRiserHeight: 0.4 })
  })

  it('keeps everything the user made: names, colors, seat colors, roof and capacity', () => {
    const result = stadiumSpecSchema.parse(migrateSpec(V1_DEFAULT))
    expect(result.meta).toEqual(V1_DEFAULT.meta)
    expect(result.roof).toEqual(V1_DEFAULT.roof)
    expect(result.tiers[0].sections[1].seatColor).toBe('#c8102e')
    expect(computeCapacity(result)).toBe(15800)
  })

  it('does not change the original data', () => {
    const copy = structuredClone(V1_DEFAULT)
    migrateSpec(copy)
    expect(copy).toEqual(V1_DEFAULT)
  })

  it('leaves current, unknown or broken data for the validation to judge', () => {
    expect(migrateSpec('oi')).toBe('oi')
    expect(migrateSpec(null)).toBeNull()
    const future = { version: 99 }
    expect(migrateSpec(future)).toBe(future)
  })

  it('an old share link (version 1) still opens', () => {
    const oldLink = compressToEncodedURIComponent(JSON.stringify(V1_DEFAULT))
    const result = specFromLinkData(oldLink)
    expect(result.ok && result.spec.version).toBe(SPEC_VERSION)
  })

  it('an old browser save (version 1) still opens', () => {
    const result = specFromJson(JSON.stringify(V1_DEFAULT))
    expect(result.ok).toBe(true)
  })
})

describe('options taken out on 2026-12-12', () => {
  it('a stadium with outside stairs or an envelope still opens, without them; ramps stay', () => {
    const base = createDefaultSpec()
    const old = specFromJson(JSON.stringify({ ...base, exits: 'stairs', envelope: { shape: 'circle', gap: 6 } }))
    expect(old).toEqual({ ok: true, spec: base })
    const ramps = specFromJson(JSON.stringify({ ...base, exits: 'ramps' }))
    expect(ramps.ok && ramps.spec.exits).toBe('ramps')
  })
})
