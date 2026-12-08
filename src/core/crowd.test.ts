import { describe, expect, it } from 'vitest'
import { buildFanBody, buildFanHead, CROWD_SHARE, crowdOnSeats, crowdWithoutSeat, HEAD_TOP, PRIMARY_SHIRTS, SECONDARY_SHIRTS } from './crowd'
import { MATRIX_SIZE } from './seatLayout'

/** n seat matrices in a row along x, each with its index in the x position. */
function seats(n: number): Float32Array {
  const out = new Float32Array(n * MATRIX_SIZE)
  for (let i = 0; i < n; i++) {
    out.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, i, 0, 0, 1], i * MATRIX_SIZE)
  }
  return out
}

const COLORS = { primary: '#ff0000', secondary: '#00ff00' }
const count = (crowd: { matrices: Float32Array }) => crowd.matrices.length / MATRIX_SIZE

describe('crowdOnSeats', () => {
  it('empty: nobody', () => {
    const crowd = crowdOnSeats(seats(500), 'empty', 'a', COLORS)
    expect(count(crowd)).toBe(0)
    expect(crowd.shirts.length).toBe(0)
  })

  it('half and full take about their share of the seats', () => {
    for (const level of ['half', 'full'] as const) {
      const share = count(crowdOnSeats(seats(4000), level, 'section-x', COLORS)) / 4000
      expect(share).toBeGreaterThan(CROWD_SHARE[level] - 0.03)
      expect(share).toBeLessThan(CROWD_SHARE[level] + 0.03)
    }
  })

  it('each fan sits exactly on a seat, never twice on the same one', () => {
    const crowd = crowdOnSeats(seats(300), 'full', 'b', COLORS)
    const xs = Array.from({ length: count(crowd) }, (_, k) => crowd.matrices[k * MATRIX_SIZE + 12])
    expect(new Set(xs).size).toBe(xs.length)
    xs.forEach((x) => expect(Number.isInteger(x) && x >= 0 && x < 300).toBe(true))
  })

  it('the same seed gives the same crowd; another seed, another one', () => {
    const a = crowdOnSeats(seats(300), 'half', 'tier-0-north', COLORS)
    expect(crowdOnSeats(seats(300), 'half', 'tier-0-north', COLORS)).toEqual(a)
    expect(crowdOnSeats(seats(300), 'half', 'tier-0-south', COLORS).matrices).not.toEqual(a.matrices)
  })

  it('most shirts are in the club colors', () => {
    const crowd = crowdOnSeats(seats(5000), 'full', 'c', COLORS)
    const n = count(crowd)
    let primary = 0
    let secondary = 0
    for (let k = 0; k < n; k++) {
      const [r, g, b] = crowd.shirts.subarray(k * 3, k * 3 + 3)
      if (r === 1 && g === 0 && b === 0) primary++
      if (r === 0 && g === 1 && b === 0) secondary++
    }
    expect(primary / n).toBeCloseTo(PRIMARY_SHIRTS, 1)
    expect(secondary / n).toBeCloseTo(SECONDARY_SHIRTS, 1)
    expect(crowd.skins.length).toBe(n * 3)
  })
})

describe('fan shapes', () => {
  it('a few triangles each, the head on top, nothing below the seat', () => {
    const body = buildFanBody()
    const head = buildFanHead()
    expect(body.positions.length / 9).toBe(10)
    expect(head.positions.length / 9).toBe(10)
    const ys = (mesh: { positions: Float32Array }) => Array.from(mesh.positions).filter((_, i) => i % 3 === 1)
    expect(Math.min(...ys(body))).toBeCloseTo(0.42)
    expect(Math.max(...ys(head))).toBeCloseTo(HEAD_TOP)
    expect(Math.min(...ys(head))).toBeGreaterThan(Math.max(...ys(body)))
  })
})

describe('crowdWithoutSeat (phase 24)', () => {
  const crowd = crowdOnSeats(seats(50), 'full', 'x', { primary: '#ff0000', secondary: '#ffffff' })
  const first = Array.from(crowd.matrices.slice(12, 15)) as [number, number, number]

  it('removes the fan sitting on the chosen seat, keeping the colors of the others in step', () => {
    const left = crowdWithoutSeat(crowd, first)
    expect(left.matrices.length).toBe(crowd.matrices.length - MATRIX_SIZE)
    expect(left.shirts.length).toBe(crowd.shirts.length - 3)
    expect(Array.from(left.shirts.slice(0, 3))).toEqual(Array.from(crowd.shirts.slice(3, 6)))
  })

  it('keeps everybody when nobody sits on that seat', () => {
    expect(crowdWithoutSeat(crowd, [9999, 0, 0])).toBe(crowd)
  })
})
