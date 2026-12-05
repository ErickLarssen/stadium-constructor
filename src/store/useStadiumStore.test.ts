import { beforeEach, describe, expect, it } from 'vitest'
import { computeCapacity } from '../core/capacity'
import { useStadiumStore } from './useStadiumStore'

const capacity = () => computeCapacity(useStadiumStore.getState().spec)

describe('useStadiumStore', () => {
  beforeEach(() => useStadiumStore.getState().resetSpec())

  it('starts with the default stadium', () => {
    expect(capacity()).toBe(15800)
  })

  it('updateTier changes one tier without touching the old spec object', () => {
    const before = useStadiumStore.getState().spec
    useStadiumStore.getState().updateTier('tier-0', { rows: 30 })
    const after = useStadiumStore.getState().spec
    expect(after.tiers[0].rows).toBe(30)
    expect(before.tiers[0].rows).toBe(25)
    expect(capacity()).toBe(30 * (2 * 192 + 2 * 124))
  })

  it('setSectionEnabled turns a side off', () => {
    useStadiumStore.getState().setSectionEnabled('tier-0', 'tier-0-north', false)
    expect(capacity()).toBe(15800 - 25 * 124)
  })

  it('resetSpec brings back the default stadium', () => {
    useStadiumStore.getState().updateTier('tier-0', { rows: 5 })
    useStadiumStore.getState().resetSpec()
    expect(capacity()).toBe(15800)
  })
})
