import { describe, expect, it } from 'vitest'
import { createDefaultSpec } from './spec'
import {
  applySideTransform,
  buildSideStandGeometry,
  buildStepProfile,
  sideTransform,
  type StepTier,
} from './standGeometry'

const tier: StepTier = { rows: 25, rowDepth: 0.8, riserHeight: 0.4, baseHeight: 1, setback: 8 }
const field = createDefaultSpec().field

/** Min and max of every coordinate (x = u, y, z = d). */
function bounds(positions: Float32Array) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], positions[i + axis])
      max[axis] = Math.max(max[axis], positions[i + axis])
    }
  }
  return { min, max }
}

describe('buildStepProfile', () => {
  it('has one step per row, starting at (setback, baseHeight)', () => {
    const steps = buildStepProfile(tier)
    expect(steps).toHaveLength(25)
    expect(steps[0]).toEqual({ dStart: 8, dEnd: 8.8, y: 1 })
  })

  it('climbs one riser and moves back one row depth per step', () => {
    const steps = buildStepProfile(tier)
    expect(steps[24].dStart).toBeCloseTo(8 + 24 * 0.8)
    expect(steps[24].y).toBeCloseTo(1 + 24 * 0.4)
  })
})

describe('buildSideStandGeometry', () => {
  const { positions, normals } = buildSideStandGeometry(tier, 105)

  it('fills the side length, from the ground to the last row', () => {
    const { min, max } = bounds(positions)
    expect(min[0]).toBeCloseTo(-52.5)
    expect(max[0]).toBeCloseTo(52.5)
    expect(min[1]).toBe(0)
    expect(max[1]).toBeCloseTo(1 + 24 * 0.4)
    expect(min[2]).toBeCloseTo(8)
    expect(max[2]).toBeCloseTo(8 + 25 * 0.8)
  })

  it('has the expected number of triangles', () => {
    // front wall 2 + treads 25*2 + risers 24*2 + back wall 2 + end caps 2*25*2
    const triangles = 2 + 50 + 48 + 2 + 100
    expect(positions.length).toBe(triangles * 9)
    expect(normals.length).toBe(positions.length)
  })

  it('makes every triangle face the same way as its normal (so it is visible from outside)', () => {
    for (let i = 0; i < positions.length; i += 9) {
      const a = [positions[i], positions[i + 1], positions[i + 2]]
      const b = [positions[i + 3], positions[i + 4], positions[i + 5]]
      const c = [positions[i + 6], positions[i + 7], positions[i + 8]]
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const facing = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
      const n = [normals[i], normals[i + 1], normals[i + 2]]
      expect(facing[0] * n[0] + facing[1] * n[1] + facing[2] * n[2]).toBeGreaterThan(0)
    }
  })

  it('skips the front wall when the first row is on the ground', () => {
    const onGround = buildSideStandGeometry({ ...tier, baseHeight: 0 }, 105)
    // no front wall (-2) and the first step has no end-cap column (-4)
    expect(onGround.positions.length).toBe((202 - 2 - 4) * 9)
  })

  it('returns nothing for an empty side', () => {
    expect(buildSideStandGeometry(tier, 0).positions.length).toBe(0)
  })
})

describe('sideTransform', () => {
  // A point 10 m out from the middle of the side's field line.
  const out10: [number, number, number] = [0, 0, 10]

  it('puts east at +Z and west at -Z', () => {
    const east = applySideTransform(sideTransform('east', field), out10)
    const west = applySideTransform(sideTransform('west', field), out10)
    expect(east[0]).toBeCloseTo(0)
    expect(east[2]).toBeCloseTo(34 + 10)
    expect(west[0]).toBeCloseTo(0)
    expect(west[2]).toBeCloseTo(-(34 + 10))
  })

  it('puts north at +X and south at -X (behind the goals)', () => {
    const north = applySideTransform(sideTransform('north', field), out10)
    const south = applySideTransform(sideTransform('south', field), out10)
    expect(north[0]).toBeCloseTo(52.5 + 10)
    expect(north[2]).toBeCloseTo(0)
    expect(south[0]).toBeCloseTo(-(52.5 + 10))
    expect(south[2]).toBeCloseTo(0)
  })

  it('lines up the ends of north/south with the field corners', () => {
    // The end of the north side (u = width/2) must sit on the field corner line z = ±34.
    const end = applySideTransform(sideTransform('north', field), [34, 0, 0])
    expect(Math.abs(end[2])).toBeCloseTo(34)
  })
})
