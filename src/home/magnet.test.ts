import { describe, expect, it } from 'vitest'
import { MAGNET, magnetOffset } from './magnet'

const box = { left: 100, top: 100, width: 200, height: 50 }

describe('magnetOffset', () => {
  it('does not move while the pointer is far', () => {
    expect(magnetOffset({ x: 100 + 200 + MAGNET.reach + 1, y: 125 }, box)).toEqual({ x: 0, y: 0 })
  })

  it('follows part of the pointer when it is near, toward it', () => {
    const near = magnetOffset({ x: 220, y: 135 }, box)
    expect(near.x).toBeCloseTo(20 * MAGNET.strength)
    expect(near.y).toBeCloseTo(10 * MAGNET.strength)
  })

  it('never moves more than max', () => {
    const edge = magnetOffset({ x: 300 + MAGNET.reach - 1, y: 125 }, box)
    expect(Math.hypot(edge.x, edge.y)).toBeCloseTo(MAGNET.max)
    expect(edge.x).toBeGreaterThan(0)
  })

  it('sits still with the pointer on the center', () => {
    expect(magnetOffset({ x: 200, y: 125 }, box)).toEqual({ x: 0, y: 0 })
  })
})
