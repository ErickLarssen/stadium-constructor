import { describe, expect, it } from 'vitest'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { stadiumBounds } from './cameraFraming'
import { computeCapacity } from './capacity'
import { ENVELOPE_THICKNESS, standEdges, stadiumEnvelope } from './envelope'
import { buildExitRamps } from './exitRamps'
import { buildStairTowers } from './exitStairs'
import { envelopeWall, facadeSkin, SKIN_BOTTOM } from './facadeSkin'
import { buildFacadePieces } from './facadeStyles'
import { buildLedFacade } from './ledFacade'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { defaultFreePoints } from './freePlan'
import { buildRoofStructure } from './roofStructure'
import { stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, ENVELOPE_GAP, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { buildStadiumSign } from './stadiumSign'
import { applyTransform, sectionTransform } from './standGeometry'
import { structureTowers, TOWER_RADIUS } from './structureTowers'
import { reservedBox } from './surroundingElements'
import { STADIUM_TEMPLATES } from './templates'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const SHAPES = ['circle', 'oval', 'superellipse'] as const
type Shape = (typeof SHAPES)[number]
type P = [number, number]

const wrapped = (spec: StadiumSpec, shape: Shape, gap = 6): StadiumSpec => ({ ...spec, envelope: { shape, gap } })

function planned(shape: StadiumShape): StadiumSpec {
  const spec = createLargeStadiumSpec()
  return { ...spec, layout: { ...spec.layout, shape, ...(shape === 'free' ? { free: { points: defaultFreePoints(spec.field) } } : {}) } }
}

/** The inner face of the wall as it is drawn: its straight pieces. */
function drawnPieces(spec: StadiumSpec): [P, P][] {
  return facadeSkin(spec, -ENVELOPE_THICKNESS).flatMap((section) =>
    section.points.slice(1).map((q, i): [P, P] => [
      [section.points[i][0], section.points[i][2]],
      [q[0], q[2]],
    ]),
  )
}

/**
 * Distance from a point to the wall; negative when the point is outside it. The wall is convex and goes
 * round the center: inside it, the nearest piece is the one whose straight line is the nearest.
 */
function clearance([x, z]: P, pieces: [P, P][]): number {
  return Math.min(
    ...pieces.map(([[ax, az], [bx, bz]]) => {
      const length = Math.hypot(bx - ax, bz - az)
      const [nx, nz] = [(bz - az) / length, (ax - bx) / length]
      const line = nx * ax + nz * az // distance from the center to the line, signed like the normal
      return Math.abs(line) - Math.sign(line) * (nx * x + nz * z)
    }),
  )
}

/** The points of the outside of the stands and of the roof. */
function standPoints(spec: StadiumSpec): P[] {
  const layout = resolvePlanLayout(spec)
  return standEdges(spec).flatMap(({ placement, d }) =>
    sectionPlan(placement, layout, spec.field)
      .path(d)
      .map(([px, pz]): P => {
        const [x, , z] = applyTransform(sectionTransform(placement, spec.field), [px, 0, pz])
        return [x, z]
      }),
  )
}

/** The corners of unit boxes (seen from above) drawn with these matrices. */
function boxPoints(matrices: Float32Array): P[] {
  const out: P[] = []
  for (let i = 0; i < matrices.length; i += 16) {
    const m = matrices.subarray(i, i + 16)
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5]) out.push([m[0] * a + m[4] * b + m[8] * c + m[12], m[2] * a + m[6] * b + m[10] * c + m[14]])
  }
  return out
}

function nearest(spec: StadiumSpec, points: P[]): number {
  const pieces = drawnPieces(spec)
  return points.reduce((least, p) => Math.min(least, clearance(p, pieces)), Infinity)
}

describe('envelope: the stadium stays inside, with the circulation gap', () => {
  const plans: [string, StadiumSpec][] = [
    ...(['rounded', 'square', 'rectangular', 'oval', 'free'] as const).map((shape): [string, StadiumSpec] => [shape, planned(shape)]),
    ...STADIUM_TEMPLATES.map((t): [string, StadiumSpec] => [t.name, t.create()]),
  ]
  for (const shape of SHAPES) {
    it.each(plans)(`${shape} round "%s"`, (_, base) => {
      for (const gap of [ENVELOPE_GAP.min, ENVELOPE_GAP.max]) {
        const spec = wrapped(base, shape, gap)
        expect(nearest(spec, standPoints(spec))).toBeGreaterThanOrEqual(gap)
      }
    })
  }

  it.each(SHAPES)('%s: outside stairs, ramps and structural towers, as they are drawn', (shape) => {
    const base = wrapped({ ...planned('rounded'), roof: { coverage: 'full', style: 'flat', color: '#d9d9d9' } }, shape)
    const stairs: StadiumSpec = { ...base, exits: 'stairs' }
    const { concrete } = buildStairTowers(stairs)
    expect(concrete.length).toBeGreaterThan(0)
    expect(nearest(stairs, boxPoints(concrete))).toBeGreaterThanOrEqual(6)

    const ramps: StadiumSpec = { ...base, exits: 'ramps' }
    const { positions } = buildExitRamps(ramps)
    const points: P[] = []
    for (let i = 0; i < positions.length; i += 3) points.push([positions[i], positions[i + 2]])
    expect(points.length).toBeGreaterThan(0)
    expect(nearest(ramps, points)).toBeGreaterThanOrEqual(6)

    const towers: StadiumSpec = { ...base, towers: { style: 'concrete' } }
    const centers = structureTowers(towers).map(({ x, z }): P => [x, z])
    expect(centers).toHaveLength(4)
    expect(nearest(towers, centers)).toBeGreaterThanOrEqual(6 + TOWER_RADIUS)
  })

  it.each(['rounded', 'square', 'oval', 'free'] as const)('the masts and their cables, as they are drawn (%s)', (shape) => {
    const spec = wrapped({ ...planned(shape), roof: { coverage: 'full', style: 'flat', color: '#d9d9d9', structure: 'masts' } }, 'circle')
    const layout = resolvePlanLayout(spec)
    const points: P[] = []
    for (const { placement, span } of stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)) {
      const { unit, matrices } = buildRoofStructure('masts', span, sectionPlan(placement, layout, spec.field).path, 'flat')
      const reach = Math.max(...unit.positions.filter((_, i) => i % 3 === 0))
      for (let i = 0; i < matrices.length; i += 16) {
        const [x, , z] = applyTransform(sectionTransform(placement, spec.field), [matrices[i] * reach + matrices[i + 12], 0, matrices[i + 2] * reach + matrices[i + 14]])
        points.push([x, z])
      }
    }
    expect(points.length).toBeGreaterThan(0)
    // The thickness of the cable itself is inside the gap.
    expect(nearest(spec, points)).toBeGreaterThanOrEqual(6 - 0.1)
  })

  it('is as small as it can be: something is almost at the gap', () => {
    for (const shape of SHAPES) {
      const spec = wrapped(planned('rounded'), shape)
      expect(nearest(spec, standPoints(spec))).toBeLessThan(6.6)
    }
  })
})

describe('envelope: shape', () => {
  it('a circle is a circle; the oval is longer along the field', () => {
    const circle = stadiumEnvelope(wrapped(createLargeStadiumSpec(), 'circle'))!
    expect(circle.a).toBe(circle.b)
    const oval = stadiumEnvelope(wrapped(createLargeStadiumSpec(), 'oval'))!
    expect(oval.a).toBeGreaterThan(oval.b)
  })

  it('a squarer superellipse is a smaller one', () => {
    const size = (exponent: number) => stadiumEnvelope({ ...createLargeStadiumSpec(), envelope: { shape: 'superellipse', gap: 6, exponent } })!.a
    expect(size(6)).toBeLessThan(size(3))
    expect(size(2)).toBeCloseTo(stadiumEnvelope(wrapped(createLargeStadiumSpec(), 'oval'))!.a, 6)
  })

  it.each(SHAPES)('%s: closed all around, one height, facing out', (shape) => {
    const spec = wrapped(createLargeStadiumSpec(), shape)
    const sections = facadeSkin(spec, 0.04)
    expect(sections).toHaveLength(8)
    sections.forEach((section, i) => {
      const start = section.points[0]
      const nextPoints = sections[(i + 1) % 8].points
      const next = nextPoints[nextPoints.length - 1]
      expect(Math.hypot(start[0] - next[0], start[2] - next[2])).toBeLessThan(1e-6)
      expect(section.top).toBe(sections[0].top)
      expect(section.bottom).toBe(SKIN_BOTTOM)
      section.normals.forEach((n, k) => expect(n[0] * section.points[k][0] + n[2] * section.points[k][2]).toBeGreaterThan(0))
    })
    const west = sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
    expect(west.points.every(([, , z]) => z < 0)).toBe(true)
    const wall = envelopeWall(spec)
    expect(allTrianglesFaceTheirNormals(wall)).toBe(true)
    expect(Math.max(...wall.positions.filter((_, i) => i % 3 === 1))).toBeCloseTo(Math.max(...standEdges(spec).map((e) => e.top)), 3)
  })

  it('goes all around even when only some sides are built, and needs at least one', () => {
    const spec = createDefaultSpec()
    const only = (keep: (i: number) => boolean) => wrapped({ ...spec, tiers: spec.tiers.map((t) => ({ ...t, sections: t.sections.map((s, i) => ({ ...s, enabled: keep(i) })) })) }, 'oval')
    expect(facadeSkin(only((i) => i === 0), 0)).toHaveLength(8)
    expect(stadiumEnvelope(only(() => false))).toBeNull()
    expect(facadeSkin(only(() => false), 0)).toEqual([])
    expect(envelopeWall(only(() => false)).positions).toHaveLength(0)
  })
})

describe('envelope: the rest of the stadium', () => {
  it('the LED and the sign go on the envelope', () => {
    const base: StadiumSpec = { ...createLargeStadiumSpec(), lighting: { facade: { pattern: 'solid' } }, sign: { sides: 'all' } }
    const spec = wrapped(base, 'circle')
    const { a } = stadiumEnvelope(spec)!
    for (const { positions } of [buildLedFacade(spec), buildStadiumSign(spec, 8)]) {
      expect(positions.length).toBeGreaterThan(0)
      for (let i = 0; i < positions.length; i += 3) {
        const radius = Math.hypot(positions[i], positions[i + 2])
        expect(radius).toBeGreaterThan(a)
        expect(radius).toBeLessThan(a + 2)
      }
    }
  })

  it.each(['cushions', 'truss', 'glass'] as const)('%s: no piece comes out mirrored (its front would be hidden)', (style) => {
    for (const spec of [createLargeStadiumSpec(), ...SHAPES.map((shape) => wrapped(createLargeStadiumSpec(), shape))]) {
      const { pieces } = buildFacadePieces({ ...spec, facade: { style } })
      expect(pieces.length).toBeGreaterThan(0)
      for (let i = 0; i < pieces.length; i += 16) {
        const [a, b, c, , d, e, f, , g, h, k] = pieces.subarray(i, i + 16)
        expect(a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g)).toBeGreaterThan(0)
      }
    }
  })

  it('a round envelope is framed as a circle, not as the box around it', () => {
    const { halfLength, radius } = stadiumBounds(wrapped(createLargeStadiumSpec(), 'circle'))
    expect(radius).toBeCloseTo(halfLength, 6)
    expect(stadiumBounds(createLargeStadiumSpec()).radius).toBeUndefined()
  })

  it('the camera and the surroundings make room for it', () => {
    const spec = wrapped(createLargeStadiumSpec(), 'circle', 20)
    const { a, b } = stadiumEnvelope(spec)!
    expect(stadiumBounds(spec).halfWidth).toBeGreaterThan(b)
    expect(reservedBox(spec).halfLength).toBeGreaterThan(a)
  })

  it('does not change the capacity, and comes back from the link', () => {
    const base = createLargeStadiumSpec()
    const spec: StadiumSpec = { ...base, envelope: { shape: 'superellipse', gap: 7.5, exponent: 3 } }
    expect(computeCapacity(spec)).toBe(computeCapacity(base))
    const back = specFromLinkData(specToLinkData(spec))
    expect(back.ok && back.spec.envelope).toEqual(spec.envelope)
  })

  it('an old stadium has none; a gap under the minimum corridor is refused', () => {
    const base = createDefaultSpec()
    expect(stadiumSpecSchema.parse(base).envelope).toBeUndefined()
    expect(stadiumSpecSchema.safeParse({ ...base, envelope: { shape: 'circle', gap: 1.7 } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...base, envelope: { shape: 'star', gap: 6 } }).success).toBe(false)
  })
})
