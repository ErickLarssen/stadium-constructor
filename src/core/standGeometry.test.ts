import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { createDefaultSpec } from './spec'
import {
  applyTransform,
  buildCornerStandGeometry,
  buildCornerStandParts,
  buildSideStandGeometry,
  buildSideStandParts,
  cornerTransform,
  mergeStandParts,
  buildStandColumns,
  buildStepProfile,
  sideTransform,
  type StepTier,
} from './standGeometry'
import { OVERHANG_THICKNESS } from './tierLayout'

const tier: StepTier = {
  rows: 25,
  rowDepth: 0.8,
  riserHeight: 0.4,
  rake: 'constant',
  topRiserHeight: 0.4,
  baseHeight: 1,
  setback: 8,
}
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
    const east = applyTransform(sideTransform('east', field), out10)
    const west = applyTransform(sideTransform('west', field), out10)
    expect(east[0]).toBeCloseTo(0)
    expect(east[2]).toBeCloseTo(34 + 10)
    expect(west[0]).toBeCloseTo(0)
    expect(west[2]).toBeCloseTo(-(34 + 10))
  })

  it('puts north at +X and south at -X (behind the goals)', () => {
    const north = applyTransform(sideTransform('north', field), out10)
    const south = applyTransform(sideTransform('south', field), out10)
    expect(north[0]).toBeCloseTo(52.5 + 10)
    expect(north[2]).toBeCloseTo(0)
    expect(south[0]).toBeCloseTo(-(52.5 + 10))
    expect(south[2]).toBeCloseTo(0)
  })

  it('lines up the ends of north/south with the field corners', () => {
    // The end of the north side (u = width/2) must sit on the field corner line z = ±34.
    const end = applyTransform(sideTransform('north', field), [34, 0, 0])
    expect(Math.abs(end[2])).toBeCloseTo(34)
  })
})

describe('buildCornerStandGeometry', () => {
  const { positions, normals } = buildCornerStandGeometry(tier)

  it('fills a quarter ring from the first row to the back edge, ground to top', () => {
    let minR = Infinity
    let maxR = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < positions.length; i += 3) {
      const r = Math.hypot(positions[i], positions[i + 2])
      minR = Math.min(minR, r)
      maxR = Math.max(maxR, r)
      maxY = Math.max(maxY, positions[i + 1])
      // Only the quarter where local x >= 0 and z >= 0.
      expect(positions[i]).toBeGreaterThanOrEqual(-1e-6)
      expect(positions[i + 2]).toBeGreaterThanOrEqual(-1e-6)
    }
    expect(minR).toBeCloseTo(8)
    expect(maxR).toBeCloseTo(28)
    expect(maxY).toBeCloseTo(1 + 24 * 0.4)
  })

  it('makes every triangle face the same way as its normal', () => {
    for (let i = 0; i < positions.length; i += 9) {
      const ab = [positions[i + 3] - positions[i], positions[i + 4] - positions[i + 1], positions[i + 5] - positions[i + 2]]
      const ac = [positions[i + 6] - positions[i], positions[i + 7] - positions[i + 1], positions[i + 8] - positions[i + 2]]
      const facing = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
      const n = [normals[i], normals[i + 1], normals[i + 2]]
      expect(facing[0] * n[0] + facing[1] * n[1] + facing[2] * n[2]).toBeGreaterThan(0)
    }
  })

  it('has the expected number of triangles', () => {
    const segments = 32
    // per slice: front 2 + treads 50 + risers 48 + back 2; plus 2 end caps of 25 columns
    expect(positions.length).toBe((segments * 102 + 2 * 25 * 2) * 9)
  })
})

describe('cornerTransform', () => {
  // A seat-row point 10 m out, at the start (θ = 0) and end (θ = 90°) of the arc.
  const arcStart: [number, number, number] = [0, 0, 10]
  const arcEnd: [number, number, number] = [10, 0, 0]
  const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]))

  // Each corner arc must start at the end of one side and finish at the end of the next.
  const cases = [
    { corner: 'ne', from: ['east', 52.5], to: ['north', -34] },
    { corner: 'nw', from: ['north', 34], to: ['west', -52.5] },
    { corner: 'sw', from: ['west', 52.5], to: ['south', -34] },
    { corner: 'se', from: ['south', 34], to: ['east', -52.5] },
  ] as const

  for (const { corner, from, to } of cases) {
    it(`joins ${from[0]} and ${to[0]} at the ${corner} corner`, () => {
      const t = cornerTransform(corner, field)
      // side point: u = end of the side, d = 10 m out
      close(applyTransform(t, arcStart), applyTransform(sideTransform(from[0], field), [from[1], 0, 10]))
      close(applyTransform(t, arcEnd), applyTransform(sideTransform(to[0], field), [to[1], 0, 10]))
    })
  }
})

describe('stand parts (each gets its own color)', () => {
  // Back edge 8 + 25 · 0.8 = 28 m; last row at 1 + 24 · 0.4 = 10.6 m.
  for (const [name, parts] of [
    ['side', buildSideStandParts(tier, 105)],
    ['corner', buildCornerStandParts(tier)],
  ] as const) {
    it(`${name}: the parts together are the whole stand`, () => {
      const whole = name === 'side' ? buildSideStandGeometry(tier, 105) : buildCornerStandGeometry(tier)
      const total = parts.steps.positions.length + parts.frontWall.positions.length + parts.backWall.positions.length
      expect(total).toBe(whole.positions.length)
    })

    it(`${name}: every part faces outward`, () => {
      for (const part of [parts.steps, parts.frontWall, parts.backWall]) {
        expect(allTrianglesFaceTheirNormals(part)).toBe(true)
      }
    })
  }

  it('side: the front wall stands at the first row, from the ground to the first step', () => {
    const { min, max } = meshBounds(buildSideStandParts(tier, 105).frontWall)
    expect(min[2]).toBeCloseTo(8)
    expect(max[2]).toBeCloseTo(8)
    expect(min[1]).toBeCloseTo(0)
    expect(max[1]).toBeCloseTo(1)
  })

  it('side: the back wall stands behind the last row, from the ground to the top step', () => {
    // With the end caps (phase 26, step 6), which reach from the front row to the back wall.
    const { min, max } = meshBounds(buildSideStandParts(tier, 105).backWall)
    expect(min[2]).toBeCloseTo(tier.setback)
    expect(max[2]).toBeCloseTo(28)
    expect(min[1]).toBeCloseTo(0)
    expect(max[1]).toBeCloseTo(10.6)
  })

  it('has no front wall when the first row is on the ground', () => {
    expect(buildSideStandParts({ ...tier, baseHeight: 0 }, 105).frontWall.positions.length).toBe(0)
  })
})

describe('overhang (hanging rows)', () => {
  // 10 rows of 0.8 m from 20 m out; ground support starts at 24 m: rows 0-4 hang.
  const hanging: StepTier = { ...tier, rows: 10, setback: 20, baseHeight: 15, supportFrom: 24 }

  it('rows in front of the support hang, 1 m thick; the rest stand on the ground', () => {
    const columns = buildStandColumns(hanging)
    expect(columns).toHaveLength(10)
    expect(columns[0].bottom).toBeCloseTo(15 - OVERHANG_THICKNESS)
    expect(columns[4].bottom).toBeGreaterThan(columns[0].bottom)
    expect(columns[5].bottom).toBe(0)
  })

  it('a row crossing the support is split in two', () => {
    const columns = buildStandColumns({ ...hanging, supportFrom: 24.3 })
    expect(columns).toHaveLength(11)
    expect(columns[5]).toMatchObject({ dStart: 24, dEnd: 24.3 })
    expect(columns[5].bottom).toBeGreaterThan(0)
    expect(columns[6]).toMatchObject({ dStart: 24.3, bottom: 0 })
  })

  it('the hanging part leaves free space under it (nothing below 14 m in front of the support)', () => {
    const side = buildSideStandParts(hanging, 50)
    const p = mergeStandParts(side).positions
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 2] < 24 - 1e-6) expect(p[i + 1]).toBeGreaterThanOrEqual(15 - OVERHANG_THICKNESS - 1e-6)
    }
  })

  it('every face of a hanging stand faces outward (side and corner)', () => {
    expect(allTrianglesFaceTheirNormals(mergeStandParts(buildSideStandParts(hanging, 50)))).toBe(true)
    expect(allTrianglesFaceTheirNormals(mergeStandParts(buildCornerStandParts(hanging, 8)))).toBe(true)
  })

  it('without supportFrom the stand is unchanged (same triangles as before)', () => {
    const { supportFrom: _none, ...grounded } = hanging
    expect(mergeStandParts(buildSideStandParts(grounded, 50)).positions.length).toBe(
      buildSideStandGeometry({ ...grounded }, 50).positions.length,
    )
    expect(buildStandColumns(grounded).every((c) => c.bottom === 0)).toBe(true)
  })
})
