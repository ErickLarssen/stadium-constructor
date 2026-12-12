import { beforeEach, describe, expect, it } from 'vitest'
import { createLargeStadiumSpec } from '../core/testStadiums'
import { useStadiumStore } from './useStadiumStore'

const store = () => useStadiumStore.getState()
const envelope = () => store().spec.envelope

describe('envelope (phase 29)', () => {
  beforeEach(() => useStadiumStore.setState({ spec: createLargeStadiumSpec() }))

  it('choosing a shape creates it; changing the shape keeps the gap; none takes it out', () => {
    store().setEnvelopeShape('circle')
    expect(envelope()).toEqual({ shape: 'circle', gap: 6 })
    store().setEnvelopeGap(12)
    store().setEnvelopeShape('oval')
    expect(envelope()).toEqual({ shape: 'oval', gap: 12 })
    store().setEnvelopeShape('none')
    expect(envelope()).toBeUndefined()
    store().undo()
    expect(envelope()).toEqual({ shape: 'oval', gap: 12 })
  })

  it('the gap and the exponent stay within their limits; the exponent is only for the superellipse', () => {
    store().setEnvelopeGap(10)
    expect(envelope()).toBeUndefined()
    store().setEnvelopeShape('circle')
    store().setEnvelopeGap(0)
    expect(envelope()?.gap).toBe(1.8)
    store().setEnvelopeGap(99)
    expect(envelope()?.gap).toBe(30)
    store().setEnvelopeExponent(5)
    expect(envelope()?.exponent).toBeUndefined()
    store().setEnvelopeShape('superellipse')
    store().setEnvelopeExponent(9)
    expect(envelope()?.exponent).toBe(6)
  })
})
