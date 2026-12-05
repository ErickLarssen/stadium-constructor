import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultSpec } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { startAutoSave } from './autoSave'
import { readSaved, type StorageLike } from './localSave'

function fakeStorage(): StorageLike & { writes: number } {
  const data = new Map<string, string>()
  const storage = {
    writes: 0,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.writes++
      data.set(key, value)
    },
    removeItem: (key: string) => void data.delete(key),
  }
  return storage
}

describe('startAutoSave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useStadiumStore.getState().setSpec(createDefaultSpec())
  })
  afterEach(() => vi.useRealTimers())

  it('saves once, 1 s after a burst of changes', () => {
    const storage = fakeStorage()
    const stop = startAutoSave(storage)
    for (let rows = 26; rows <= 30; rows++) {
      useStadiumStore.getState().updateTier('tier-0', { rows })
      vi.advanceTimersByTime(100)
    }
    expect(storage.writes).toBe(0)
    vi.advanceTimersByTime(1000)
    expect(storage.writes).toBe(1)
    const saved = readSaved(storage)
    expect(saved?.ok && saved.spec.tiers[0].rows).toBe(30)
    stop()
  })

  it('saves what is pending when stopped (like closing the page)', () => {
    const storage = fakeStorage()
    const stop = startAutoSave(storage)
    useStadiumStore.getState().setClubName('Pendente FC')
    stop()
    const saved = readSaved(storage)
    expect(saved?.ok && saved.spec.meta.clubName).toBe('Pendente FC')
  })

  it('does not save when nothing changed', () => {
    const storage = fakeStorage()
    const stop = startAutoSave(storage)
    vi.advanceTimersByTime(5000)
    stop()
    expect(storage.writes).toBe(0)
  })
})
