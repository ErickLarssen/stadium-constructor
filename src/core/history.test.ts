import { describe, expect, it } from 'vitest'
import { createHistory, HISTORY_LIMIT, MERGE_WINDOW_MS, recordChange, redo, undo } from './history'

describe('history', () => {
  it('undoes and redoes in the right order', () => {
    let h = createHistory<string>()
    h = recordChange(h, 'A', null, 0) // A -> B
    h = recordChange(h, 'B', null, 1000) // B -> C
    const u1 = undo(h, 'C')!
    expect(u1.value).toBe('B')
    const u2 = undo(u1.history, 'B')!
    expect(u2.value).toBe('A')
    expect(undo(u2.history, 'A')).toBeNull()
    const r1 = redo(u2.history, 'A')!
    expect(r1.value).toBe('B')
    const r2 = redo(r1.history, 'B')!
    expect(r2.value).toBe('C')
    expect(redo(r2.history, 'C')).toBeNull()
  })

  it('forgets the redo steps after a new change', () => {
    let h = createHistory<string>()
    h = recordChange(h, 'A', null, 0)
    const u = undo(h, 'B')!
    h = recordChange(u.history, 'A', null, 1000) // A -> X instead of redoing B
    expect(h.future).toHaveLength(0)
  })

  it(`keeps at most ${HISTORY_LIMIT} steps`, () => {
    let h = createHistory<number>()
    for (let i = 0; i < 80; i++) h = recordChange(h, i, null, i * 1000)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
    expect(h.past[0]).toBe(80 - HISTORY_LIMIT) // the oldest ones were dropped
  })

  it('keeps at least 20 steps (roadmap requirement)', () => {
    expect(HISTORY_LIMIT).toBeGreaterThanOrEqual(20)
  })

  it('merges quick changes with the same key into one step (one slider drag = one undo)', () => {
    let h = createHistory<number>()
    h = recordChange(h, 25, 'rows', 0)
    h = recordChange(h, 26, 'rows', 100)
    h = recordChange(h, 27, 'rows', 200)
    expect(h.past).toEqual([25])
    expect(undo(h, 28)!.value).toBe(25)
  })

  it('keeps merging while the drag goes on, even past the window in total', () => {
    let h = createHistory<number>()
    for (let i = 0; i < 10; i++) h = recordChange(h, i, 'rows', i * (MERGE_WINDOW_MS - 100))
    expect(h.past).toEqual([0])
  })

  it('does not merge after a pause, or with a different key, or with no key', () => {
    let h = createHistory<number>()
    h = recordChange(h, 1, 'rows', 0)
    h = recordChange(h, 2, 'rows', MERGE_WINDOW_MS + 1) // pause
    h = recordChange(h, 3, 'setback', MERGE_WINDOW_MS + 2) // other control
    h = recordChange(h, 4, null, MERGE_WINDOW_MS + 3) // button click
    h = recordChange(h, 5, null, MERGE_WINDOW_MS + 4)
    expect(h.past).toEqual([1, 2, 3, 4, 5])
  })

  it('does not merge a change made right after an undo', () => {
    let h = createHistory<number>()
    h = recordChange(h, 1, 'rows', 0)
    const u = undo(h, 2)!
    h = recordChange(u.history, 1, 'rows', 10)
    expect(h.past).toEqual([1])
  })
})
