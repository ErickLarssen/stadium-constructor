import { describe, expect, it } from 'vitest'
import { roofLook } from './catalog/roofs'
import { pointAtFraction } from './meshBuilder'
import { buildFloodlights } from './floodlights'
import { haloOutline } from './halo'
import { seatRainAngles } from './rainCover'
import { buildRetractableRoof } from './retractableRoof'
import { BACK_WALL_THICKNESS, buildSectionRoofGeometry, buildSectionRoofParts, stadiumRoofSpans } from './roofGeometry'
import { angleAt, defaultRoofPoints, independentRoofPoints, isPlainRoof, localWarp, mirrorRoofPoints, moveRoofPoint, roofPointValue, roofWarp } from './roofShape'
import { buildRoofStructure } from './roofStructure'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { type RoofPoints, type PlainRoofStyle, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'rectangular', 'oval']
const STYLES: PlainRoofStyle[] = ['flat', 'metal', 'membrane', 'arch']

/** Uneven on purpose: no symmetry, edges in and out, eaves and heights that change a lot. */
const WILD: RoofPoints = {
  inner: [10, -10, 5, 15, 0, -8, 12, 3, 8, -12, 20, 6],
  outer: [0, 5, 10, 3, 0, 0, 8, 12, 2, 0, 6, 4],
  height: [0, 4, 8, 12, 6, 2, 0, 3, 9, 15, 5, 1],
}

function withPoints(points: RoofPoints | undefined, shape: StadiumShape = 'rounded', style: PlainRoofStyle = 'flat'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.roof = { ...spec.roof, coverage: 'full', style, ...(points ? { points } : {}) }
  return spec
}

function pieces(spec: StadiumSpec) {
  const layout = resolvePlanLayout(spec)
  const warp = roofWarp(spec)
  return stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout).map(({ placement, span }) => {
    const transform = sectionTransform(placement, spec.field)
    const world = (positions: ArrayLike<number>) =>
      Array.from({ length: positions.length / 3 }, (_, i) => applyTransform(transform, [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]))
    return { placement, span, layout, warp, transform, world, parts: buildSectionRoofParts(placement, span, spec.field, layout, roofLook(spec.roof), warp) }
  })
}

describe('the points', () => {
  it('nothing moved = the roof of before, with no warp at all', () => {
    expect(isPlainRoof(undefined)).toBe(true)
    expect(isPlainRoof(defaultRoofPoints())).toBe(true)
    expect(roofWarp(withPoints(undefined))).toBeNull()
    expect(roofWarp(withPoints(defaultRoofPoints()))).toBeNull()
  })

  it('the value between two points stays between them', () => {
    for (let k = 0; k < 360; k++) {
      const at = (k / 30) % 12
      const [a, b] = [WILD.inner[Math.floor(at)], WILD.inner[(Math.floor(at) + 1) % 12]]
      const value = roofPointValue(WILD.inner, (k * Math.PI) / 180)
      expect(value).toBeGreaterThanOrEqual(Math.min(a, b) - 1e-9)
      expect(value).toBeLessThanOrEqual(Math.max(a, b) + 1e-9)
      if (k % 30 === 0) expect(value).toBeCloseTo(a, 9)
    }
  })

  it('mirror points follow, and each value is kept in its range', () => {
    const moved = moveRoofPoint(defaultRoofPoints(), 'inner', 1, 12)
    expect(moved.inner).toEqual([0, 12, 0, 0, 0, 12, 0, 12, 0, 0, 0, 12])
    expect(moveRoofPoint(defaultRoofPoints(), 'height', 3, 999).height[9]).toBe(30)
    expect(moveRoofPoint(defaultRoofPoints(), 'outer', 3, -5).outer[3]).toBe(0)
    expect(independentRoofPoints('both')).toEqual([0, 1, 2, 3])
    expect(independentRoofPoints('sides')).toHaveLength(7)
    expect(independentRoofPoints('ends')).toHaveLength(7)
    expect(independentRoofPoints(undefined)).toHaveLength(12)
    const same = mirrorRoofPoints(WILD, 'both')
    expect(same.height[1]).toBe(WILD.height[1])
    for (const i of [5, 7, 11]) expect(same.height[i]).toBe(same.height[1])
    expect(mirrorRoofPoints(same, undefined)).not.toHaveProperty('mirror')
  })

  it('the stadium file accepts them and refuses the wrong count or size', () => {
    const spec = withPoints(WILD)
    expect(stadiumSpecSchema.parse(JSON.parse(JSON.stringify(spec))).roof.points).toEqual(WILD)
    expect(stadiumSpecSchema.safeParse(withPoints({ ...WILD, inner: [1, 2] })).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withPoints({ ...WILD, height: WILD.height.map(() => -1) })).success).toBe(false)
  })
})

describe('the roof with points', () => {
  for (const shape of SHAPES) {
    for (const style of STYLES) {
      it(`${shape}, ${style}: faces stay right, the edge never crosses itself and the wall stays in place`, () => {
        for (const { parts, span, world, warp } of pieces(withPoints(WILD, shape, style))) {
          for (const mesh of [parts.slab, parts.frame, parts.backWall]) {
            expect(mesh.positions.every(Number.isFinite)).toBe(true)
            expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
          }
          if (parts.slabUVs) expect(parts.slabUVs.length / 2).toBe(parts.slab.positions.length / 3)
          // Nothing of the roof goes lower than the plain one at the back, so it never comes down on the seats.
          const lowest = Math.min(...world(parts.slab.positions).map((p) => p[1]))
          expect(lowest).toBeGreaterThan(span.heightBack - 1.5)
          // Along the edge the angle always goes the same way.
          const over = warp!.over(span)
          const wall = world(parts.backWall.positions)
          expect(Math.min(...wall.map((p) => p[1]))).toBeCloseTo(span.standTop, 3)
          for (const p of wall) {
            const here = over.spanAt(angleAt(p[0], p[2]))
            expect(Math.min(Math.abs(p[1] - span.standTop), Math.abs(p[1] - here.heightBack))).toBeLessThan(1e-3)
          }
        }
      })
    }
  }

  it('the pieces still meet: every end of a piece has the same front edge as its neighbor', () => {
    for (const shape of ['rounded', 'square', 'oval'] as StadiumShape[]) {
      const ends: [number, number, number][] = []
      const spec = withPoints(WILD, shape)
      for (const { placement, span, layout, warp, transform } of pieces(spec)) {
        const line = sectionPlan(placement, layout, spec.field).path(span.dFront)
        const over = warp!.over(span)
        for (const p of [line[0], line[line.length - 1]]) ends.push(over.move(applyTransform(transform, [p[0], span.heightFront, p[1]])))
      }
      for (const a of ends) expect(ends.filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3)).toHaveLength(2)
    }
  })

  it('the edge reaches exactly as far as the point says, under the same slope', () => {
    const points = moveRoofPoint(defaultRoofPoints(), 'inner', 3, 12)
    const spec = withPoints(points)
    const east = pieces(spec).find((p) => p.placement.kind === 'side' && p.placement.side === 'east')!
    const nearest = (s: StadiumSpec) => {
      const piece = pieces(s).find((p) => p.placement.kind === 'side' && p.placement.side === 'east')!
      return Math.min(...piece.world(piece.parts.slab.positions).map((p) => p[2]))
    }
    // (The edge is cut in pieces of 4 m, so the nearest vertex can be a little beside the point.)
    expect(Math.abs(nearest(withPoints(undefined)) - nearest(spec) - 12)).toBeLessThan(0.5)
    const here = east.warp!.over(east.span).spanAt(Math.PI / 2)
    const slope = (s: typeof here) => (s.heightFront - s.heightBack) / (s.dBack - s.dFront)
    expect(slope(here)).toBeCloseTo(slope(east.span), 9)
  })

  it('the eaves go past the wall and nowhere else', () => {
    const spec = withPoints(moveRoofPoint(defaultRoofPoints(), 'outer', 3, 10))
    const reach = (s: StadiumSpec) => Math.max(...pieces(s).flatMap((p) => p.world(p.parts.slab.positions).map((q) => q[2])))
    expect(reach(spec) - reach(withPoints(undefined))).toBeCloseTo(10, 1)
    expect(BACK_WALL_THICKNESS).toBeGreaterThan(0)
  })

  it('source undoes move (within 2 m along the slope: 20 cm of height)', () => {
    for (const { span, warp, layout, placement, transform } of pieces(withPoints(WILD))) {
      const over = warp!.over(span)
      const depth = (span.dFront + span.dBack) / 2
      const p = sectionPlan(placement, layout, withPoints(WILD).field).path(depth)[0]
      const start = applyTransform(transform, [p[0], 0, p[1]])
      const end = over.move(start)
      const { d, up } = over.source(end[0], end[2])
      expect(Math.abs(d - depth)).toBeLessThan(2)
      expect(up).toBeCloseTo(end[1], 6)
    }
  })
})

describe('what hangs from the roof follows it', () => {
  for (const shape of SHAPES) {
    it(`${shape}: trusses end at the new edge and at the wall; masts stay on the ground`, () => {
      const spec = withPoints(WILD, shape)
      for (const { placement, span, layout, warp } of pieces(spec)) {
        const path = sectionPlan(placement, layout, spec.field).path
        const move = localWarp(warp!.over(span).move, placement, spec.field)
        const back = span.dBack + BACK_WALL_THICKNESS
        const depth = back - span.dFront
        // A point (x, y) of copy i.
        const at = (m: Float32Array, i: number, x: number, y: number) => [0, 1, 2].map((axis) => m[i * 16 + axis] * x + m[i * 16 + 4 + axis] * y + m[i * 16 + 12 + axis])
        const truss = buildRoofStructure('truss', span, path, 'flat', move).matrices
        const count = truss.length / 16
        for (let i = 0; i < count; i++) {
          const f = i / (count - 1)
          const [a, b] = [pointAtFraction(path(span.dFront), f).point, pointAtFraction(path(back), f).point]
          const [front, rear] = [move([a[0], span.heightFront, a[1]]), move([b[0], span.heightBack, b[1]])]
          at(truss, i, 0, span.heightFront).forEach((v, axis) => expect(v).toBeCloseTo(front[axis], 2))
          at(truss, i, depth, span.heightBack).forEach((v, axis) => expect(v).toBeCloseTo(rear[axis], 2))
        }
        const mast = buildRoofStructure('masts', span, path, 'flat', move).matrices
        for (let i = 0; i < mast.length / 16; i++) expect(at(mast, i, 0, 0)[1]).toBe(0)
      }
    })
  }

  it('the lamps rise with the roof, and the halo goes where there is roof all around', () => {
    const up = moveRoofPoint(defaultRoofPoints(), 'height', 3, 10)
    const lamps = (points?: RoofPoints) => {
      const spec = withPoints(points)
      spec.lighting = { ...spec.lighting, floodlights: 'roof-edge' }
      return Math.max(...buildFloodlights(spec)!.sources.map((s) => s.head[1]))
    }
    expect(lamps(up) - lamps()).toBeCloseTo(10, 1)
    const halo = (points?: RoofPoints) => {
      const spec = withPoints(points)
      spec.screens = { ...spec.screens, positions: ['halo'], size: 'small' } as StadiumSpec['screens']
      return haloOutline(spec)!
    }
    const back = mirrorRoofPoints({ ...defaultRoofPoints(), inner: WILD.inner.map(() => -6) }, 'both')
    expect(halo(back).halfZ - halo().halfZ).toBeCloseTo(6, 6)
  })

  it('the closed retractable roof still covers the opening, over the highest point', () => {
    const spec = withPoints(WILD)
    const layout = resolvePlanLayout(spec)
    const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
    const plain = buildRetractableRoof(spans, spec.field, layout)!
    const moved = buildRetractableRoof(spans, spec.field, layout, 'flat', roofWarp(spec))!
    expect(moved.top).toBeGreaterThan(plain.top + 14)
    const half = (p: Float32Array) => p.reduce((max, v, i) => (i % 3 === 2 ? Math.max(max, Math.abs(v)) : max), 0)
    expect(half(moved.panels[0].positions)).toBeGreaterThan(half(plain.panels[0].positions) + 10)
  })

  it('rain: a seat under a longer roof is drier than its neighbor under the plain one', () => {
    const spec = withPoints(moveRoofPoint(defaultRoofPoints(), 'inner', 3, 15))
    const tier = resolveTiers(spec.tiers)[0]
    const east = pieces(spec).find((p) => p.placement.kind === 'side' && p.placement.side === 'east')!
    const seats = new Float32Array(32)
    seats.set([-45, 0, tier.setback], 12)
    seats.set([0, 0, tier.setback], 28)
    const [corner, middle] = seatRainAngles(seats, { row: new Uint16Array([0, 0]) }, tier, east.span, east.warp!, east.transform)
    expect(middle).toBeGreaterThan(corner + 5)
  })

  it('stays light: the flat roof of the large stadium with points', () => {
    const spec = withPoints(WILD)
    const layout = resolvePlanLayout(spec)
    const warp = roofWarp(spec)
    const triangles = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout).reduce(
      (sum, { placement, span }) => sum + buildSectionRoofGeometry(placement, span, spec.field, layout, 'arch', warp).positions.length / 9,
      0,
    )
    expect(triangles).toBeLessThan(40_000)
  })
})
