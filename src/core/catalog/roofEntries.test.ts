import { describe, expect, it } from 'vitest'
import { createDefaultSpec, type Roof, stadiumSpecSchema } from '../spec'
import { FACADES } from './facades'
import { applyRoofEntry, ROOF_ENTRIES, roofEntryId } from './roofEntries'
import { STYLE_ENTRIES } from './stylePreviews'

const FACADE_ENTRIES = [...STYLE_ENTRIES, ...FACADES]
const plain: Roof = { coverage: 'full', style: 'flat', color: '#d9d9d9' }

describe('the gallery of roofs', () => {
  it('has the 44 of docs/CATALOGO.md, each with its own id, name and texts', () => {
    expect(ROOF_ENTRIES.map((entry) => entry.id).sort()).toEqual(Array.from({ length: 44 }, (_, i) => `c${String(i + 1).padStart(2, '0')}`))
    expect(new Set(ROOF_ENTRIES.map((entry) => entry.name)).size).toBe(44)
    for (const { hint, name } of ROOF_ENTRIES) expect(hint.length > 10 && hint.endsWith('.') && name.length <= 26).toBe(true)
  })

  it('every facade and every roof goes with one of the other kind that exists', () => {
    const roofs = new Set(ROOF_ENTRIES.map((entry) => entry.id))
    const facades = new Set(FACADE_ENTRIES.map((entry) => entry.id))
    expect(FACADE_ENTRIES.filter((entry) => !roofs.has(entry.pair)).map((entry) => entry.id)).toEqual([])
    expect(ROOF_ENTRIES.filter((entry) => !facades.has(entry.pair)).map((entry) => entry.id)).toEqual([])
  })

  it('each choice is recognized afterwards, whatever the roof was before, and makes a valid stadium', () => {
    const spec = createDefaultSpec()
    for (const from of ROOF_ENTRIES) {
      const before = applyRoofEntry(plain, from.id)
      for (const to of ROOF_ENTRIES) {
        const roof = applyRoofEntry(before, to.id)
        expect(roofEntryId(roof)).toBe(to.id)
        if (from === ROOF_ENTRIES[0] || to === ROOF_ENTRIES[0]) expect(stadiumSpecSchema.safeParse({ ...spec, roof }).success).toBe(true)
      }
    }
  })

  it('keeps the coverage of each section; a stadium without any roof gets one everywhere', () => {
    const partial: Roof = { ...plain, coverage: 'none', sectionCoverage: { west: 'partial' } }
    expect(applyRoofEntry(partial, 'c09')).toMatchObject({ coverage: 'none', sectionCoverage: { west: 'partial' } })
    const open = applyRoofEntry({ ...plain, coverage: 'none', sectionCoverage: { west: 'none' } }, 'c09')
    expect(open.coverage).toBe('full')
    expect(open.sectionCoverage).toBeUndefined()
  })

  it('the trusses the user added stay with another design, but not with a tall structure', () => {
    const trussed: Roof = { ...plain, style: 'metal', structure: 'truss' }
    expect(applyRoofEntry(trussed, 'c09').structure).toBe('truss')
    expect(applyRoofEntry(trussed, 'c29').structure).toBeUndefined()
    expect(applyRoofEntry(trussed, 'c19').structure).toBe('truss')
    expect(applyRoofEntry(trussed, 'c01').structure).toBeUndefined()
  })

  it('the panels of the retractable roof are only in their own entry', () => {
    const panels = applyRoofEntry(plain, 'c38')
    expect(panels.retractable).toEqual({ closed: true })
    for (const id of ['c01', 'c05', 'c09', 'c44']) expect(applyRoofEntry(panels, id).retractable).toBeUndefined()
  })

  it('an unknown id changes nothing', () => {
    expect(applyRoofEntry(plain, 'c99')).toBe(plain)
  })
})
