// One test for the whole catalogue (phase 29): a new row of data is checked by just being there.

import { describe, expect, it } from 'vitest'
import { specFromJson, specToJson } from '../../persistence/specJson'
import { facadeSkin } from '../facadeSkin'
import { createDefaultSpec, type StadiumShape, type StadiumSpec } from '../spec'
import { createLargeStadiumSpec } from '../testStadiums'
import { buildCatalogFacade, buildDesign } from './buildFacade'
import { designDepth, facadeDepth } from './facadeDepth'
import { FACADES } from './facades'
import { CUT_OUTS, paintAt } from './paint'
import { pieceShape, shapeTriangles } from './shapes'
import { makeRun, runLength, skinRuns } from './skinRun'
import { MAX_LAYER_DEPTH, MAX_PIECES, MAX_TRIANGLES, type PieceShape, type WallProfile } from './types'
import { profileAt, profileDepth } from './wallProfile'

const SHAPES: PieceShape[] = ['box', 'dome', 'diamond', 'hex', 'pyramid', 'triangle', 'triangleDown', 'scale', 'disc', 'column', 'wedge', 'archRound', 'archPointed', 'bush']
const PROFILES: WallProfile[] = ['straight', 'flare', 'taper', 'belly', 'waist', 'wavy']

/** A flat wall 60 × 24 m facing +z, so "outward" is just z. */
const flat = (profile?: WallProfile) =>
  makeRun([[0, 0, 0], [60, 0, 0]], [24.3], 0.3, false, profile ? { form: profile, depth: profileDepth(profile, 24), height: 24 } : undefined)

const large = (design: string, shape: StadiumShape = 'rounded'): StadiumSpec => {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.facade = { style: 'catalog', design }
  return spec
}

describe('pieces of the engines', () => {
  it('every shape fits its 1 × 1 × 1 box and faces out', () => {
    for (const shape of SHAPES) {
      const { positions, normals } = pieceShape(shape)
      for (let i = 0; i < positions.length; i += 3) {
        expect(Math.abs(positions[i])).toBeLessThanOrEqual(0.5 + 1e-6)
        expect(Math.abs(positions[i + 1])).toBeLessThanOrEqual(0.5 + 1e-6)
        expect(positions[i + 2]).toBeGreaterThanOrEqual(-1e-6)
        expect(positions[i + 2]).toBeLessThanOrEqual(1 + 1e-6)
        expect(normals[i + 2]).toBeGreaterThan(-0.2)
      }
    }
  })

  it('profiles stand out from 0 to 1, never inside the wall', () => {
    for (const profile of PROFILES) {
      for (let h = 0; h <= 1; h += 0.05) {
        for (const angle of [0, 1, 2, 4]) {
          expect(profileAt(profile, h, angle)).toBeGreaterThanOrEqual(0)
          expect(profileAt(profile, h, angle)).toBeLessThanOrEqual(1 + 1e-9)
        }
      }
    }
  })

  for (const shape of ['rounded', 'oval', 'square'] as StadiumShape[]) {
    it(`${shape}: the wall is one closed line, facing out; rectangular: one line per side`, () => {
      const runs = skinRuns(facadeSkin(large('f07', shape), 0.04))
      expect(runs).toHaveLength(1)
      expect(runs[0].closed).toBe(true)
      runs[0].normals.forEach((n, i) => expect(n[0] * runs[0].points[i][0] + n[2] * runs[0].points[i][2]).toBeGreaterThan(0))
      expect(skinRuns(facadeSkin(large('f07', 'rectangular'), 0.04)).every((run) => !run.closed && runLength(run) > 10)).toBe(true)
    })
  }
})

describe('rows of data', () => {
  it('ids are unique and well formed; names are unique; texts are short', () => {
    expect(new Set(FACADES.map((d) => d.id)).size).toBe(FACADES.length)
    expect(new Set(FACADES.map((d) => d.name)).size).toBe(FACADES.length)
    for (const d of FACADES) {
      expect(d.id).toMatch(/^f\d\d$/)
      expect(d.pair).toMatch(/^c\d\d$/)
      expect(d.name.length).toBeGreaterThan(2)
      expect(d.name.length).toBeLessThanOrEqual(26)
      expect(d.hint.length).toBeGreaterThan(10)
      expect(d.hint.length).toBeLessThanOrEqual(90)
      expect(d.hint.endsWith('.')).toBe(true)
    }
  })

  it('no two designs are the same with other colors', () => {
    const bare = (value: unknown) => JSON.stringify(value, (key, v) => (key === 'colors' || key === 'color' ? undefined : v))
    const seen = new Map<string, string>()
    for (const d of FACADES) {
      const key = bare([d.skin, d.layers])
      expect(seen.get(key), `${d.id} = ${seen.get(key)}`).toBeUndefined()
      seen.set(key, d.id)
    }
  })
})

for (const design of FACADES) {
  describe(`${design.id} ${design.name}`, () => {
    it('depth inside the limit', () => {
      expect(designDepth(design)).toBeLessThanOrEqual(MAX_LAYER_DEPTH)
    })

    it('drawing: every color exists, and cut-outs have some holes but not only holes', () => {
      const { paint } = design.skin
      if (!paint) return
      let holes = 0
      const N = 64
      for (let i = 0; i < N * N; i++) {
        const p = paintAt(paint, ((i % N) + 0.5) / N, (Math.floor(i / N) + 0.5) / N)
        expect(p.tone >= 0 && p.tone <= paint.colors.length - 1).toBe(true)
        holes += p.hole ? 1 : 0
      }
      if (CUT_OUTS.includes(paint.pattern)) expect(holes).toBeGreaterThan(N * N * 0.02)
      expect(holes).toBeLessThan(N * N * 0.75)
    })

    it('on a flat wall: fronts visible, nothing inside the wall or past its depth', () => {
      for (const profile of PROFILES) {
        const built = buildDesign(design, [flat(profile)])
        const limit = profileDepth(profile, 24) + designDepth(design)
        for (let i = 2; i < built.skin.positions.length; i += 3) {
          expect(built.skin.positions[i]).toBeGreaterThanOrEqual(-1e-4)
          expect(built.skin.positions[i]).toBeLessThanOrEqual(limit + 1e-4)
        }
        for (const { pieces } of built.layers) {
          expect(pieces.tones.length).toBeGreaterThan(0)
          const m = pieces.matrices
          for (let i = 0; i < m.length; i += 16) {
            const det =
              m[i] * (m[i + 5] * m[i + 10] - m[i + 6] * m[i + 9]) - m[i + 1] * (m[i + 4] * m[i + 10] - m[i + 6] * m[i + 8]) + m[i + 2] * (m[i + 4] * m[i + 9] - m[i + 5] * m[i + 8])
            // A mirrored piece (negative) would be drawn without its front.
            expect(det).toBeGreaterThan(0)
            expect(m[i + 13]).toBeGreaterThan(0)
            expect(m[i + 13]).toBeLessThan(25)
            // The middle of the front of the piece.
            expect(m[i + 14] + m[i + 10]).toBeLessThanOrEqual(limit + 0.35)
            expect(m[i + 14]).toBeGreaterThanOrEqual(-0.3)
          }
        }
      }
    })

    it('on every plan: inside the limits, skin facing out, and back from a link', () => {
      for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
        const spec = large(design.id, shape)
        const built = buildCatalogFacade(spec)!
        let triangles = built.skin.positions.length / 9
        let pieces = 0
        for (const layer of built.layers) {
          pieces += layer.pieces.tones.length
          triangles += layer.pieces.tones.length * shapeTriangles(layer.pieces.shape)
          expect(layer.pieces.matrices.every(Number.isFinite)).toBe(true)
        }
        expect(pieces).toBeLessThanOrEqual(MAX_PIECES)
        expect(triangles).toBeLessThanOrEqual(MAX_TRIANGLES * 1.25)
        const { positions: p, normals: n } = built.skin
        let inward = 0
        for (let i = 0; i < p.length; i += 9) if (p[i] * n[i] + p[i + 2] * n[i + 2] < -1) inward++
        expect(inward / (p.length / 9)).toBeLessThan(0.02)
        expect(specFromJson(specToJson(spec))).toEqual({ ok: true, spec })
      }
    })
  })
}

describe('choices of the user', () => {
  it('unknown design, or a catalogue facade without a design: refused', () => {
    const spec = createDefaultSpec()
    const read = (facade: unknown) => specFromJson(JSON.stringify({ ...spec, facade })).ok
    expect(read({ style: 'catalog', design: 'f07', accent: '#112233', profile: 'waist', size: 1.5 })).toBe(true)
    expect(read({ style: 'catalog', design: 'f999' })).toBe(false)
    expect(read({ style: 'catalog' })).toBe(false)
    expect(read({ style: 'metal', design: 'f07' })).toBe(false)
  })

  it('size changes the number of pieces; the depth for the LED stays true', () => {
    const count = (size: number) => buildCatalogFacade({ ...large('f13'), facade: { style: 'catalog', design: 'f13', size } })!.layers[0].pieces.tones.length
    expect(count(0.8)).toBeGreaterThan(count(1.5))
    expect(facadeDepth({ style: 'catalog', design: 'f13', size: 2 })).toBeGreaterThanOrEqual(facadeDepth({ style: 'catalog', design: 'f13' }))
  })
})
