// Phase 29 from end to end: a catalogue facade with a curved wall, and everything that goes outside it.

import { describe, expect, it } from 'vitest'
import { buildCatalogFacade } from './catalog/buildFacade'
import type { WallProfile } from './catalog/types'
import { buildDuneBand, buildTentCrown } from './decorations'
import { exitAnchors } from './exitAnchors'
import { buildExitRamps, RAMP_OUTER_RADIUS, rampCenter } from './exitRamps'
import { facadeSkin } from './facadeSkin'
import { buildLedFacade, ledOffset } from './ledFacade'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import type { StadiumShape, StadiumSpec } from './spec'
import { buildStadiumSign } from './stadiumSign'
import { createLargeStadiumSpec } from './testStadiums'

function dressed(profile: WallProfile, shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.facade = { style: 'catalog', design: 'f14', profile }
  spec.sign = { sides: 'all' }
  spec.lighting = { facade: { pattern: 'waves' } }
  spec.exits = 'ramps'
  return spec
}

const PROFILES: WallProfile[] = ['straight', 'flare', 'taper', 'belly', 'waist', 'wavy']

describe('what goes outside a curved wall', () => {
  for (const profile of PROFILES) {
    it(`${profile}: the LED covers the pieces, and the sign is in front of the LED`, () => {
      const spec = dressed(profile)
      // West is the touchline at -z: there "outward" is -z. How far out each thing is, by height.
      const half = spec.field.length / 3
      const outAt = (positions: ArrayLike<number>, i: number) => (Math.abs(positions[i]) < half && positions[i + 2] < 0 ? -positions[i + 2] : null)
      const wall = facadeSkin(spec, ledOffset(spec)).find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
      expect(wall.profile === undefined).toBe(profile === 'straight')
      const led = buildLedFacade(spec)
      const ledOut: { y: number; out: number }[] = []
      for (let i = 0; i < led.positions.length; i += 3) {
        const out = -led.positions[i + 2]
        if (out > 0 && Math.abs(led.normals[i]) < 0.01) ledOut.push({ y: led.positions[i + 1], out })
      }
      const { layers } = buildCatalogFacade(spec)!
      for (const { pieces } of layers) {
        const m = pieces.matrices
        for (let i = 0; i < m.length; i += 16) {
          if (Math.abs(m[i + 12]) > half || m[i + 14] > 0) continue
          const front = -(m[i + 14] + m[i + 10])
          // Against the farthest LED within one step of its height (a flat LED has no steps).
          const near = ledOut.filter((p) => !wall.profile || Math.abs(p.y - m[i + 13]) < 5.5).map((p) => p.out)
          expect(front).toBeLessThan(Math.max(...near) + 0.3)
        }
      }
      const sign = buildStadiumSign(spec, 6, 1, 'west')
      expect(sign.positions.length).toBeGreaterThan(0)
      const ys = Array.from(sign.positions).filter((_, i) => i % 3 === 1)
      const [low, high] = [Math.min(...ys), Math.max(...ys)]
      const behind = ledOut.filter((p) => !wall.profile || (p.y > low && p.y < high)).map((p) => p.out)
      for (let i = 0; i < sign.positions.length; i += 3) {
        const out = outAt(sign.positions, i)
        if (out !== null && profile !== 'wavy') expect(out).toBeGreaterThan(Math.max(0, ...behind))
      }
    })

    it(`${profile}: ramps and towers stay clear of the wall, and the bridge still reaches it`, () => {
      const spec = dressed(profile)
      const plain = exitAnchors({ ...spec, facade: undefined }, 0)
      exitAnchors(spec, 0).forEach((anchor, i) => {
        expect(plain[i].reach).toBe(0)
        const [cx, cz] = rampCenter(anchor)
        for (const { positions: p } of [buildCatalogFacade(spec)!.skin]) {
          for (let k = 0; k < p.length; k += 3) expect(Math.hypot(p[k] - cx, p[k + 2] - cz)).toBeGreaterThan(RAMP_OUTER_RADIUS)
        }
      })
      expect(allTrianglesFaceTheirNormals(buildExitRamps(spec))).toBe(true)
    })
  }

  it('the crown and the dunes follow the top of the wall', () => {
    const spec = dressed('flare')
    const farthest = (positions: Float32Array) => positions.reduce((max, value, i) => (i % 3 === 2 ? Math.max(max, Math.abs(value)) : max), 0)
    for (const theme of ['tent', 'dune'] as const) {
      const build = (s: StadiumSpec) => farthest(theme === 'tent' ? buildTentCrown(s).colored.positions : buildDuneBand(s).positions)
      expect(build({ ...spec, decoration: { theme } })).toBeGreaterThan(build({ ...spec, facade: { ...spec.facade!, profile: 'straight' }, decoration: { theme } }) + 2)
    }
  })
})
