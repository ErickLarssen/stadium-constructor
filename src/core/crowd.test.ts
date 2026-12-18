import { describe, expect, it } from 'vitest'
import {
  BODY_TOP,
  buildFanBody,
  buildFanDetail,
  DETAIL_COUNT,
  DETAIL_PARTS,
  DETAIL_RADIUS,
  detailGroup,
  fansNear,
  buildFanHead,
  buildHair,
  CROWD_SHARE,
  crowdOnSeats,
  crowdWithoutSeat,
  fanLook,
  HAIR_STYLES,
  hairGroup,
  HEAD_TOP,
  PRIMARY_SHIRTS,
  scaled,
  SEAT_TOP,
  SECONDARY_SHIRTS,
  SHOULDERS,
  SITTING_HEIGHT,
  SLUMP,
} from './crowd'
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

describe('every fan a little different (phase 37, step 3)', () => {
  const crowd = crowdOnSeats(seats(3000), 'full', 'looks', COLORS)
  const n = count(crowd)
  /** Where a point of the model (seat frame) ends up for fan k, through a matrix list. */
  const place = (list: Float32Array, k: number, [x, y, z]: [number, number, number]) => {
    const m = list.subarray(k * MATRIX_SIZE, (k + 1) * MATRIX_SIZE)
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
  }

  it('keeps who sits where and the shirts of before (the looks come from another sequence)', () => {
    const again = crowdOnSeats(seats(3000), 'full', 'looks', COLORS)
    expect(again).toEqual(crowd)
    expect(crowd.bodies.length).toBe(crowd.matrices.length)
    expect(crowd.heads.length).toBe(crowd.matrices.length)
    expect(crowd.hair.length).toBe(n)
  })

  it('sits on the seat, the head right on the body, at a sitting height between the 5th and 95th percentile (§1)', () => {
    const tops: number[] = []
    for (let k = 0; k < n; k++) {
      const seatY = place(crowd.matrices, k, [0, SEAT_TOP, 0])[1]
      expect(place(crowd.bodies, k, [0, SEAT_TOP, 0])[1]).toBeCloseTo(seatY, 6)
      const bodyTop = place(crowd.bodies, k, [0, BODY_TOP, 0])[1]
      expect(place(crowd.heads, k, [0, BODY_TOP + 0.02, 0])[1]).toBeCloseTo(bodyTop + 0.02, 6)
      tops.push(place(crowd.heads, k, [0, HEAD_TOP, 0])[1] - seatY)
    }
    const low = (SITTING_HEIGHT.women.mean - 1.66 * SITTING_HEIGHT.women.spread) * SLUMP
    const high = (SITTING_HEIGHT.men.mean + 1.66 * SITTING_HEIGHT.men.spread) * SLUMP
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(low - 1e-6)
    expect(Math.max(...tops)).toBeLessThanOrEqual(high + 1e-6)
    // Not all the same: a spread of several centimeters.
    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(0.12)
  })

  it('bodies wider and narrower, as the shoulders (§1)', () => {
    const widths = Array.from({ length: n }, (_, k) => crowd.bodies[k * MATRIX_SIZE])
    expect(Math.min(...widths)).toBeLessThan(0.9)
    expect(Math.max(...widths)).toBeGreaterThan(1.1)
    const look = fanLook(SITTING_HEIGHT.men.mean, SHOULDERS.men.mean, 1)
    expect(look.body.x).toBeGreaterThan(1)
  })

  it('all the hair styles, all the skin tones, and the hair or cap colors', () => {
    for (let s = 0; s < HAIR_STYLES.length; s++) expect(crowd.hair.includes(s), HAIR_STYLES[s]).toBe(true)
    const tones = new Set<string>()
    for (let k = 0; k < n; k++) tones.add(Array.from(crowd.skins.subarray(k * 3, k * 3 + 3)).join())
    expect(tones.size).toBe(8)
    const total = HAIR_STYLES.reduce((sum, style) => sum + hairGroup(crowd, style).matrices.length / MATRIX_SIZE, 0)
    expect(total).toBe(n)
  })

  it('hair shapes: bald has none, the cap has a brim toward the field (-Z), few triangles', () => {
    expect(buildHair('bald').positions.length).toBe(0)
    for (const style of ['short', 'long', 'cap'] as const) expect(buildHair(style).positions.length / 9).toBeLessThanOrEqual(20)
    const zs = Array.from(buildHair('cap').positions).filter((_, i) => i % 3 === 2)
    expect(Math.min(...zs)).toBeLessThan(-0.1)
  })

  it('a scale with pivot keeps the pivot height in place', () => {
    const m = scaled([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 2, 0, 1], { x: 1.2, y: 1.1, z: 1, pivot: 0.42, up: 0 })
    expect(m[5] * 0.42 + m[13]).toBeCloseTo(2 + 0.42, 9)
  })

  it('removing the seat of the camera keeps every list in step', () => {
    const first = [crowd.matrices[12], crowd.matrices[13], crowd.matrices[14]] as [number, number, number]
    const left = crowdWithoutSeat(crowd, first)
    expect(left.hair.length).toBe(n - 1)
    expect(left.bodies.length).toBe(left.matrices.length)
    expect(left.hair[0]).toBe(crowd.hair[1])
  })
})

describe('finer fans near the camera (phase 37, step 4)', () => {
  const crowd = crowdOnSeats(seats(3000), 'full', 'near', COLORS)
  const xs = (m: { positions: Float32Array }, axis: number) => Array.from(m.positions).filter((_, i) => i % 3 === axis)

  it('arms beside the trunk, forearms forward, eyes and nose on the face (front = -Z), few triangles', () => {
    for (const part of Object.keys(DETAIL_PARTS) as (keyof typeof DETAIL_PARTS)[]) {
      expect(buildFanDetail(part).positions.length / 9, part).toBeGreaterThan(0)
      expect(buildFanDetail(part).positions.length / 9, part).toBeLessThanOrEqual(20)
    }
    const sleeves = buildFanDetail('sleeves')
    expect(Math.min(...xs(sleeves, 0).map(Math.abs))).toBeGreaterThanOrEqual(0.18 - 1e-9)
    expect(Math.min(...xs(buildFanDetail('hands'), 2))).toBeLessThan(-0.2)
    const eyes = buildFanDetail('eyes')
    expect(Math.min(...xs(eyes, 2))).toBeLessThan(-0.05)
    expect(Math.min(...xs(eyes, 1))).toBeGreaterThan(BODY_TOP + 0.02)
    expect(Math.max(...xs(eyes, 1))).toBeLessThan(HEAD_TOP)
    expect(Math.min(...xs(buildFanDetail('neck'), 2))).toBeLessThan(-0.07)
  })

  it('picks the nearest fans within the radius, at most DETAIL_COUNT, nearest first', () => {
    // The seats are in a row along x, one meter apart.
    const near = fansNear(crowd, [100, 1, 0])
    expect(near.length).toBeGreaterThan(0)
    expect(near.length).toBeLessThanOrEqual(DETAIL_COUNT)
    const x = (k: number) => crowd.heads[k * MATRIX_SIZE + 12]
    for (const k of near) expect(Math.abs(x(k) - 100)).toBeLessThanOrEqual(DETAIL_RADIUS)
    for (let i = 1; i < near.length; i++) expect(Math.abs(x(near[i]) - 100)).toBeGreaterThanOrEqual(Math.abs(x(near[i - 1]) - 100) - 1e-6)
    expect(fansNear(crowd, [100, 1, 0], 30, 5).length).toBe(5)
    expect(fansNear(crowd, [100, 500, 0])).toEqual([])
  })

  it('each part follows the body or the head of the fan, with the shirt or skin color', () => {
    const near = fansNear(crowd, [10, 1, 0], 30, 4)
    const sleeves = detailGroup(crowd, near, 'sleeves')
    const eyes = detailGroup(crowd, near, 'eyes')
    expect(Array.from(sleeves.matrices.subarray(0, 16))).toEqual(Array.from(crowd.bodies.subarray(near[0] * 16, near[0] * 16 + 16)))
    expect(Array.from(sleeves.colors!.subarray(0, 3))).toEqual(Array.from(crowd.shirts.subarray(near[0] * 3, near[0] * 3 + 3)))
    expect(Array.from(eyes.matrices.subarray(16, 32))).toEqual(Array.from(crowd.heads.subarray(near[1] * 16, near[1] * 16 + 16)))
    expect(eyes.colors).toBeNull()
  })
})
