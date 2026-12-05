import { describe, expect, it } from 'vitest'
import { createDefaultSpec } from '../core/spec'
import { readSaved, SAVE_KEY, type StorageLike, writeSaved } from './localSave'

/** A fake browser storage kept in memory. */
function fakeStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

/** A storage that refuses everything, like a blocked or full one. */
const brokenStorage: StorageLike = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('full')
  },
  removeItem: () => {
    throw new Error('blocked')
  },
}

describe('local save', () => {
  it('saves and reads back the same stadium', () => {
    const storage = fakeStorage()
    const spec = createDefaultSpec()
    spec.meta.clubName = 'Clube Teste'
    expect(writeSaved(storage, spec)).toBe(true)
    expect(storage.data.has(SAVE_KEY)).toBe(true)
    expect(readSaved(storage)).toEqual({ ok: true, spec })
  })

  it('returns null when nothing is saved', () => {
    expect(readSaved(fakeStorage())).toBeNull()
    expect(readSaved(null)).toBeNull()
  })

  it('reports a damaged save', () => {
    const storage = fakeStorage()
    storage.setItem(SAVE_KEY, '{ quebrado')
    expect(readSaved(storage)).toEqual({ ok: false, problem: 'corrupted' })
    storage.setItem(SAVE_KEY, '{"version": 1}')
    expect(readSaved(storage)).toEqual({ ok: false, problem: 'invalid' })
  })

  it('does not break when the browser blocks the storage', () => {
    expect(writeSaved(brokenStorage, createDefaultSpec())).toBe(false)
    expect(readSaved(brokenStorage)).toBeNull()
  })
})
