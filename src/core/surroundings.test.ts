import { describe, expect, it } from 'vitest'
import { createDefaultSpec } from './spec'
import { ENVIRONMENT_LOOKS, environmentLook, groundShade, NO_ENVIRONMENT, type Environment } from './surroundings'
import { stadiumSpecSchema } from './spec'

const ENVIRONMENTS = Object.keys(ENVIRONMENT_LOOKS) as Environment[]

describe('environment look', () => {
  it('without surroundings: the neutral ground and sky of before', () => {
    expect(environmentLook(createDefaultSpec())).toBe(NO_ENVIRONMENT)
  })

  it('six environments, each with its own ground', () => {
    expect(ENVIRONMENTS).toEqual(['city', 'park', 'countryside', 'desert', 'mountains', 'coast'])
    for (const environment of ENVIRONMENTS) {
      expect(environmentLook({ surroundings: { environment } })).toBe(ENVIRONMENT_LOOKS[environment])
    }
    expect(new Set(ENVIRONMENTS.map((e) => ENVIRONMENT_LOOKS[e].groundColor)).size).toBe(6)
    expect(ENVIRONMENT_LOOKS.desert.groundKind).toBe('sand')
    expect(ENVIRONMENT_LOOKS.city.groundKind).toBe('pavement')
  })

  it('the schema accepts the environments and refuses others', () => {
    const spec = createDefaultSpec()
    for (const environment of ENVIRONMENTS) expect(stadiumSpecSchema.safeParse({ ...spec, surroundings: { environment } }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, surroundings: { environment: 'moon' } }).success).toBe(false)
  })
})

describe('ground shade', () => {
  for (const kind of ['grass', 'sand', 'earth', 'pavement'] as const) {
    it(`${kind}: varies around 1, stays in range, the same every time`, () => {
      const shade = groundShade(kind, 64)
      expect(shade.length).toBe(64 * 64)
      const values = [...shade]
      expect(Math.min(...values)).toBeGreaterThan(0.6)
      expect(Math.max(...values)).toBeLessThanOrEqual(255 / 200)
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.05)
      expect(groundShade(kind, 64)).toEqual(shade)
    })
  }

  it('plain: all 1', () => {
    expect([...groundShade('plain', 8)].every((v) => v === 1)).toBe(true)
  })
})
