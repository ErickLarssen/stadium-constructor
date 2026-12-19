import { describe, expect, it } from 'vitest'
import { FACADES } from './catalog/facades'
import { ROOF_ENTRIES } from './catalog/roofEntries'
import { STYLE_ENTRIES } from './catalog/stylePreviews'
import { computeCapacity } from './capacity'
import { homeFacts, placeMesh, SHOWCASE_TEMPLATE, showcaseStadium } from './showcase'
import { applyTransform } from './standGeometry'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'

describe('the stadium of the home (phase 44, step 4)', () => {
  const spec = createFromTemplate(SHOWCASE_TEMPLATE)
  const stadium = showcaseStadium(spec)

  it('placeMesh moves points like applyTransform and only turns the normals', () => {
    const transform = { position: [10, 2, -5] as [number, number, number], rotationY: 0.7 }
    const mesh = { positions: new Float32Array([1, 2, 3]), normals: new Float32Array([1, 0, 0]) }
    const placed = placeMesh(mesh, transform)
    const expected = applyTransform(transform, [1, 2, 3])
    expected.forEach((value, i) => expect(placed.positions[i]).toBeCloseTo(value, 4))
    expect(Math.hypot(...placed.normals)).toBeCloseTo(1)
    expect(placed.normals[1]).toBe(0)
  })

  it('has one seat for every place of its capacity, each turned to the field', () => {
    expect(stadium.seats.length / 4).toBe(computeCapacity(spec))
    for (let i = 0; i < stadium.seats.length; i += 4 * 997) {
      const [x, , z, angle] = stadium.seats.slice(i, i + 4)
      // Facing the field: the seat's "back" direction points away from the middle.
      expect(Math.sin(angle) * x + Math.cos(angle) * z).toBeGreaterThan(0)
    }
  })

  it('has concrete and roof (and a facade when the template has one), whole triangles, and a size to frame the camera', () => {
    const withFacade = showcaseStadium(createFromTemplate('modern-arena'))
    for (const mesh of [stadium.concrete, withFacade.facade]) {
      expect(mesh.positions.length).toBeGreaterThan(0)
      expect(mesh.positions.length % 9).toBe(0)
      expect(mesh.normals.length).toBe(mesh.positions.length)
      expect(mesh.positions.every(Number.isFinite)).toBe(true)
    }
    expect(stadium.radius).toBeGreaterThan(spec.field.length / 2)
    expect(stadium.height).toBeGreaterThan(10)
  })

  it('a stadium without facade or roof still works', () => {
    const open = showcaseStadium(createFromTemplate('oval-cauldron'))
    expect(open.facade.positions.length).toBe(0)
    expect(open.seats.length).toBeGreaterThan(0)
  })
})

describe('homeFacts', () => {
  const facts = homeFacts()

  it('counts the templates and what the facade and roof galleries list', () => {
    expect(facts.templates).toBe(STADIUM_TEMPLATES.length)
    expect(facts.facades).toBe(STYLE_ENTRIES.length + FACADES.length)
    expect(facts.roofs).toBe(ROOF_ENTRIES.length)
    // The roof gallery is the one of phase 30 ("as 44 coberturas").
    expect(facts.roofs).toBe(44)
  })

  it('the biggest template is at least as big as every template, and the shown one is the showcase', () => {
    for (const template of STADIUM_TEMPLATES) expect(facts.biggest.capacity).toBeGreaterThanOrEqual(computeCapacity(createFromTemplate(template.id)))
    expect(facts.shown.name).toBe(STADIUM_TEMPLATES.find((t) => t.id === SHOWCASE_TEMPLATE)!.name)
    expect(facts.shown.capacity).toBe(computeCapacity(createFromTemplate(SHOWCASE_TEMPLATE)))
  })
})
