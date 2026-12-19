import { describe, expect, it } from 'vitest'
import { hasSavedStadium, SAVE_KEY, type StorageLike } from './saveKeys'

function memory(entries: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(entries))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

describe('hasSavedStadium', () => {
  it('is true when something is saved, false when nothing or an empty text is', () => {
    expect(hasSavedStadium(memory({ [SAVE_KEY]: '{"version":1}' }))).toBe(true)
    expect(hasSavedStadium(memory())).toBe(false)
    expect(hasSavedStadium(memory({ [SAVE_KEY]: '' }))).toBe(false)
  })

  it('is false without a storage or when reading it fails', () => {
    expect(hasSavedStadium(null)).toBe(false)
    const blocked: StorageLike = { getItem: () => { throw new Error('blocked') }, setItem: () => {}, removeItem: () => {} }
    expect(hasSavedStadium(blocked)).toBe(false)
  })
})
