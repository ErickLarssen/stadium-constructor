import { describe, expect, it } from 'vitest'
import type { StorageLike } from './localSave'
import { hasSeenWelcome, markWelcomeSeen } from './welcome'

function fakeStorage(): StorageLike {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const blocked: StorageLike = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
  removeItem: () => {},
}

describe('welcome screen memory', () => {
  it('is not seen on a first visit, and is remembered after closing', () => {
    const storage = fakeStorage()
    expect(hasSeenWelcome(storage)).toBe(false)
    markWelcomeSeen(storage)
    expect(hasSeenWelcome(storage)).toBe(true)
  })

  it('shows the screen (and does not break) when the storage is blocked or missing', () => {
    expect(hasSeenWelcome(blocked)).toBe(false)
    expect(() => markWelcomeSeen(blocked)).not.toThrow()
    expect(hasSeenWelcome(null)).toBe(false)
  })
})
