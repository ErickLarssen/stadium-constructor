import { describe, expect, it } from 'vitest'
import { bloomLook, defaultFinish, occlusionScale, occlusionStep, REFRESH_FRAMES, STILL_FRAMES } from './photoFinish'

describe('realistic finish of photo mode (phase 38, step 3)', () => {
  it('starts on, except at the low quality', () => {
    expect(defaultFinish('low')).toBe(false)
    expect(defaultFinish('medium')).toBe(true)
    expect(defaultFinish('high')).toBe(true)
  })

  it('the occlusion uses fewer pixels below high quality', () => {
    expect(occlusionScale('high')).toBe(1)
    expect(occlusionScale('medium')).toBeLessThan(1)
  })

  it('the occlusion waits for the camera to stop, is worked out once a second, and is fresh in the saved photo', () => {
    expect(occlusionStep(0, false)).toBe('off')
    expect(occlusionStep(STILL_FRAMES - 1, false)).toBe('off')
    expect(occlusionStep(STILL_FRAMES, false)).toBe('compute')
    expect(occlusionStep(STILL_FRAMES + 1, false)).toBe('reuse')
    expect(occlusionStep(STILL_FRAMES + REFRESH_FRAMES, false)).toBe('compute')
    expect(occlusionStep(0, true)).toBe('compute')
  })

  it('the glow is strongest at night and faintest by day', () => {
    expect(bloomLook('night').strength).toBeGreaterThan(bloomLook('sunset').strength)
    expect(bloomLook('sunset').strength).toBeGreaterThan(bloomLook('day').strength)
    expect(bloomLook('day').strength).toBe(0)
    expect(bloomLook('day').threshold).toBeGreaterThan(bloomLook('night').threshold)
  })
})
