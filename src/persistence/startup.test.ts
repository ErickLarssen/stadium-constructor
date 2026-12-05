import { describe, expect, it } from 'vitest'
import { createDefaultSpec } from '../core/spec'
import { createLargeStadiumSpec } from '../core/testStadiums'
import { specToLinkData } from './shareLink'
import { chooseStartSpec } from './startup'

const mine = { ...createDefaultSpec(), meta: { ...createDefaultSpec().meta, stadiumName: 'Meu Estádio' } }
const shared = createLargeStadiumSpec()
const savedOk = { ok: true as const, spec: mine }
const savedBroken = { ok: false as const, problem: 'corrupted' as const }

describe('chooseStartSpec', () => {
  it('first visit: the default stadium, no warning', () => {
    expect(chooseStartSpec(null, null)).toMatchObject({ source: 'default', notice: null, backup: null })
  })

  it('no link: opens the saved stadium', () => {
    expect(chooseStartSpec(null, savedOk)).toMatchObject({ spec: mine, source: 'saved', notice: null })
  })

  it('damaged save: opens the default and warns', () => {
    expect(chooseStartSpec(null, savedBroken)).toMatchObject({ source: 'default', notice: 'save-invalid' })
  })

  it('valid link: opens it and keeps my stadium as a backup', () => {
    expect(chooseStartSpec(specToLinkData(shared), savedOk)).toEqual({
      spec: shared,
      source: 'link',
      notice: 'shared-loaded',
      backup: mine,
    })
  })

  it('valid link with nothing saved: opens it, nothing to back up', () => {
    expect(chooseStartSpec(specToLinkData(shared), null)).toMatchObject({ source: 'link', notice: null, backup: null })
  })

  it('my own link: no warning, no backup', () => {
    expect(chooseStartSpec(specToLinkData(mine), savedOk)).toMatchObject({ source: 'link', notice: null, backup: null })
  })

  it('broken link: warns and keeps MY saved stadium (never the default over it)', () => {
    expect(chooseStartSpec('quebrado', savedOk)).toMatchObject({ spec: mine, source: 'saved', notice: 'link-invalid' })
  })

  it('broken link and nothing saved: the default stadium, with the warning', () => {
    expect(chooseStartSpec('quebrado', null)).toMatchObject({ source: 'default', notice: 'link-invalid' })
  })
})
