import { describe, expect, it } from 'vitest'
import { createDefaultSpec } from '../core/spec'
import { createLargeStadiumSpec } from '../core/testStadiums'
import { buildShareUrl, linkDataFromHash, specFromLinkData, specToLinkData } from './shareLink'
import { specToJson } from './specJson'
import { compressToEncodedURIComponent } from 'lz-string'

describe('share link', () => {
  it('gives back exactly the same stadium (round trip)', () => {
    const spec = createLargeStadiumSpec()
    spec.meta.stadiumName = 'Estádio São João — "Caldeirão"'
    spec.tiers[0].sections[0].seatColor = '#c8102e'
    const result = specFromLinkData(specToLinkData(spec))
    expect(result).toEqual({ ok: true, spec })
  })

  it('only uses characters that are safe in a link', () => {
    expect(specToLinkData(createLargeStadiumSpec())).toMatch(/^[A-Za-z0-9+\-$]*$/)
  })

  it('keeps even the big 3-tier stadium under 2000 characters (safe in any browser or chat app)', () => {
    expect(specToLinkData(createLargeStadiumSpec()).length).toBeLessThan(2000)
  })

  it('refuses broken data', () => {
    expect(specFromLinkData('')).toEqual({ ok: false, problem: 'corrupted' })
    expect(specFromLinkData('isto-nao-e-um-estadio')).toMatchObject({ ok: false })
    const cut = specToLinkData(createDefaultSpec()).slice(0, 40)
    expect(specFromLinkData(cut)).toMatchObject({ ok: false })
  })

  it('refuses a readable but invalid stadium (e.g. 10 tiers, unknown version)', () => {
    const tooManyTiers = { ...createDefaultSpec(), version: 99 }
    expect(specFromLinkData(compressToEncodedURIComponent(JSON.stringify(tooManyTiers)))).toEqual({
      ok: false,
      problem: 'invalid',
    })
    expect(specFromLinkData(compressToEncodedURIComponent('{"oi": 1}'))).toEqual({ ok: false, problem: 'invalid' })
  })
})

describe('linkDataFromHash', () => {
  it('reads the "s" field and keeps "+" as it is', () => {
    expect(linkDataFromHash('#s=ab+c$d')).toBe('ab+c$d')
    expect(linkDataFromHash('#x=1&s=abc')).toBe('abc')
  })

  it('returns null when there is no stadium in the hash', () => {
    expect(linkDataFromHash('')).toBeNull()
    expect(linkDataFromHash('#')).toBeNull()
    expect(linkDataFromHash('#sobre')).toBeNull()
  })
})

describe('buildShareUrl', () => {
  it('replaces any old hash and the link opens the same stadium', () => {
    const spec = createDefaultSpec()
    const url = buildShareUrl(spec, 'https://exemplo.dev/estadios/?x=1#s=velho')
    expect(url.startsWith('https://exemplo.dev/estadios/?x=1#s=')).toBe(true)
    const result = specFromLinkData(linkDataFromHash(new URL(url).hash)!)
    expect(result.ok && specToJson(result.spec)).toBe(specToJson(spec))
  })
})
