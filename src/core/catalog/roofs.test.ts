import { describe, expect, it } from 'vitest'
import { stadiumBounds } from '../cameraFraming'
import { checkRoofShape } from '../feasibility'
import { roofSystem } from '../roofLimits'
import { densePath, roofWarp } from '../roofShape'
import { BACK_WALL_THICKNESS, buildSectionRoofParts, ROOF_CLEARANCE, roofTopHeight, stadiumRoofSpans } from '../roofGeometry'
import { allTrianglesFaceTheirNormals } from '../meshTestUtils'
import type { PlanPath } from '../meshBuilder'
import { resolvePlanLayout, sectionPlan } from '../sectionPlan'
import { specFromJson, specToJson } from '../../persistence/specJson'
import { createDefaultSpec, type StadiumShape, type StadiumSpec } from '../spec'
import { createFromTemplate, STADIUM_TEMPLATES } from '../templates'
import { createLargeStadiumSpec } from '../testStadiums'
import { resolveTiers } from '../tierLayout'
import { buildRoofBars } from './roofBars'
import { buildRoofCrown, stadiumOutline } from './roofCrown'
import { buildRoofPieces } from './roofPieces'
import { buildRoofDesign, designTop, rowCount, surfaceHeight } from './roofSurface'
import { roofSheets } from './roofSheets'
import { roofLook, ROOFS } from './roofs'
import { MAX_ROOF_RISE, type RoofDesign, type RoofSurface } from './roofTypes'
import { shapeTriangles } from './shapes'
import { MAX_PIECES, MAX_TRIANGLES } from './types'

const SHAPES: StadiumShape[] = ['rounded', 'oval', 'square', 'rectangular']
const POINTS = {
  inner: [4, -6, 5, 10, 0, -4, 8, 3, 6, -8, 10, 4],
  outer: [0, 5, 10, 3, 0, 0, 8, 12, 2, 0, 6, 4],
  height: [0, 3, 6, 8, 5, 2, 0, 3, 7, 9, 5, 1],
}

function large(design: string, shape: StadiumShape = 'rounded', points?: StadiumSpec['roof']['points']): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.roof = { ...spec.roof, coverage: 'full', style: 'catalog', design, ...(points && { points }) }
  return spec
}

/** Every form, with its usual sizes: some have no design of the catalogue yet. */
const FORMS: RoofSurface[] = [
  { form: 'slab' },
  { form: 'courses', row: 1.5, rise: 0.2 },
  { form: 'open' },
  { form: 'pleat', bay: 5, rise: 2 },
  { form: 'origami', bay: 10, row: 8, rise: 3 },
  { form: 'hull', bay: 12, rise: 4 },
  { form: 'puff', bay: 12, row: 12, rise: 3 },
  { form: 'lip', rise: 4 },
  { form: 'peak', bay: 16, row: 16, rise: 7 },
  { form: 'pyramid', bay: 12, row: 12, rise: 3 },
  { form: 'sail', bay: 20, rise: 6 },
  { form: 'vault', bay: 8, row: 7, rise: 6 },
  { form: 'facet', bay: 8, row: 7, rise: 7 },
  { form: 'petal', bay: 26, rise: 4, twist: 1 },
  { form: 'petal', bay: 24, rise: 7, curl: 0.75, grow: 0.5 },
]

describe('rows of data', () => {
  it('ids are unique and well formed; names are unique; texts are short', () => {
    expect(new Set(ROOFS.map((d) => d.id)).size).toBe(ROOFS.length)
    expect(new Set(ROOFS.map((d) => d.name)).size).toBe(ROOFS.length)
    for (const d of ROOFS) {
      expect(d.id).toMatch(/^c\d\d$/)
      expect(d.pair).toMatch(/^f\d\d$/)
      expect(d.name.length).toBeLessThanOrEqual(26)
      expect(d.hint.length).toBeLessThanOrEqual(90)
      expect(d.hint.endsWith('.')).toBe(true)
      for (const values of Object.values(d.shape ?? {})) expect(values).toHaveLength(12)
    }
  })
})

describe('forms of the surface', () => {
  for (const surface of FORMS) {
    it(`${surface.form}: on the line at the back wall, never under it, never over its height`, () => {
      const rows = rowCount(surface, 50)
      const rise = surface.form === 'slab' || surface.form === 'courses' ? 0 : (surface.rise ?? 0)
      let top = 0
      for (let i = 0; i <= 80; i++) {
        // The joints between two pieces of roof meet: the same height at both ends of an even number of bays.
        expect(surfaceHeight(surface, 0, i / 80, rows)).toBeCloseTo(surfaceHeight(surface, 4, i / 80, rows), 9)
        expect(surfaceHeight(surface, i / 20, 0, rows)).toBeCloseTo(0, 6)
        for (let j = 0; j <= 80; j++) {
          const height = surfaceHeight(surface, i / 20, j / 80, rows)
          expect(height).toBeGreaterThanOrEqual(0)
          top = Math.max(top, height)
        }
      }
      expect(top).toBeLessThanOrEqual(rise + 1e-9)
      expect(top).toBeGreaterThanOrEqual(rise * 0.8)
    })

    it(`${surface.form}: closed shapes facing the right way on every plan, bent or not`, () => {
      const design: RoofDesign = { ...ROOFS[0], surface, edge: undefined, frame: { color: 'main', size: 0.3, beams: 10, rows: 10, ...(surface.form === 'peak' && { posts: 1 }) } }
      for (const shape of SHAPES) {
        const spec = large('c03', shape)
        const layout = resolvePlanLayout(spec)
        for (const { placement, span } of stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)) {
          const line = { dFront: span.dFront, back: span.dBack + BACK_WALL_THICKNESS, heightFront: span.heightFront, heightBack: span.heightBack }
          const plan = sectionPlan(placement, layout, spec.field).path
          for (const path of [plan, densePath(plan, span.dBack)]) {
            const parts = buildRoofDesign(design, line, path)
            expect(allTrianglesFaceTheirNormals(parts.surface)).toBe(true)
            expect(parts.tones).toHaveLength(parts.surface.positions.length / 3)
            expect(parts.surface.positions.every(Number.isFinite) && parts.frame.positions.every(Number.isFinite)).toBe(true)
            expect(parts.surface.positions.length > 0).toBe(surface.form !== 'open')
          }
        }
      }
    })
  }
})

for (const design of ROOFS) {
  describe(`${design.id} ${design.name}`, () => {
    it('height inside the limit; every color is used', () => {
      expect(designTop(design)).toBeLessThanOrEqual(MAX_ROOF_RISE)
      const spec = large(design.id)
      const layout = resolvePlanLayout(spec)
      const used = new Set<number>()
      for (const { placement, span } of stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)) {
        buildSectionRoofParts(placement, span, spec.field, layout, design).tones!.forEach((tone) => used.add(tone))
      }
      expect(used.size).toBe(design.surface.form === 'open' ? 0 : (design.surface.colors?.length ?? 1))
    })

    it('on every plan, plain or bent: over the clearance, under its own top, with few enough triangles', () => {
      for (const shape of SHAPES) {
        for (const points of [undefined, POINTS]) {
          const spec = large(design.id, shape, points)
          const layout = resolvePlanLayout(spec)
          const warp = roofWarp(spec)
          let triangles = 0
          for (const { placement, span } of stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)) {
            const parts = buildSectionRoofParts(placement, span, spec.field, layout, design, warp)
            expect(parts.tones).toHaveLength(parts.slab.positions.length / 3)
            let low = Infinity
            let high = -Infinity
            for (let i = 1; i < parts.slab.positions.length; i += 3) {
              low = Math.min(low, parts.slab.positions[i])
              high = Math.max(high, parts.slab.positions[i])
            }
            // Bent, it also has the eaves: a board outside the wall, a bit under the thinnest surfaces.
            expect(low).toBeGreaterThanOrEqual(span.standTop + ROOF_CLEARANCE - (warp ? 0.3 : 1e-3))
            if (!warp) expect(high).toBeLessThanOrEqual(roofTopHeight(span, design) + 1e-3)
            triangles += (parts.slab.positions.length + parts.frame.positions.length) / 9
          }
          for (const { layer, pieces } of buildRoofPieces(spec)) {
            const count = pieces.tones.length
            expect(count).toBeGreaterThan(0)
            expect(count).toBeLessThanOrEqual(MAX_PIECES)
            triangles += count * shapeTriangles(layer.shape)
            const m = pieces.matrices
            for (let i = 0; i < m.length; i += 16) {
              const det =
                m[i] * (m[i + 5] * m[i + 10] - m[i + 6] * m[i + 9]) - m[i + 1] * (m[i + 4] * m[i + 10] - m[i + 6] * m[i + 8]) + m[i + 2] * (m[i + 4] * m[i + 9] - m[i + 5] * m[i + 8])
              // Not mirrored, and standing up from the roof.
              expect(det).toBeGreaterThan(0)
              expect(m[i + 9]).toBeGreaterThan(0)
            }
          }
          expect(triangles).toBeLessThanOrEqual(MAX_TRIANGLES)
        }
      }
    })

    it('no template gets a blocked or too steep roof with it', () => {
      for (const { id } of STADIUM_TEMPLATES) {
        const spec = createFromTemplate(id)
        spec.roof = { ...spec.roof, coverage: 'full', style: 'catalog', design: design.id }
        expect(checkRoofShape(spec).filter((r) => r.level === 'block' || r.id === 'roof-slope')).toEqual([])
      }
    })

    it('comes back from a link', () => {
      const spec = large(design.id)
      expect(specFromJson(specToJson(spec))).toEqual({ ok: true, spec })
    })
  })
}

it('pyramids have flat faces on a deep roof with long corners too: their ridges follow the grid', () => {
  const surface: RoofSurface = { form: 'pyramid', bay: 12, row: 12, rise: 3 }
  // A fan: 10 m long at the front and 90 m at the back, so it needs more cuts along than across.
  const fan: PlanPath = (d) => [[0, d], [10 + d * 2, d]]
  const { positions } = buildRoofDesign({ ...ROOFS[0], surface, frame: undefined }, { dFront: 0, back: 40, heightFront: 0, heightBack: 0 }, fan).surface
  const rows = rowCount(surface, 40)
  const bays = 2 * Math.round(50 / 12 / 2)
  for (let i = 0; i < positions.length; i += 9) {
    // The middle of a triangle has the height of the form there only when no ridge crosses it.
    const at = (axis: number) => (positions[i + axis] + positions[i + 3 + axis] + positions[i + 6 + axis]) / 3
    const height = surfaceHeight(surface, (at(0) / (10 + at(2) * 2)) * bays, 1 - at(2) / 40, rows)
    expect(Math.abs(at(1) - height)).toBeLessThan(0.15)
  }
})

/** Ends of the bar whose matrix starts at i. */
function ends(m: Float32Array, i: number) {
  const end = (s: number) => [0, 1, 2].map((axis) => m[i + 12 + axis] + (m[i + 8 + axis] + s * m[i + 4 + axis]) / 2)
  return [end(-1), end(1)]
}

describe('bars and tall structures', () => {
  const SPECS = SHAPES.flatMap((shape) => [undefined, POINTS].map((points) => ({ shape, points })))
  const BARRED = ROOFS.filter((d) => d.bars)
  const CROWNED = ROOFS.filter((d) => d.crown)

  for (const { id, name, bars } of BARRED) {
    it(`${id} ${name}: bars on the surface, from the back wall to the front, not too many`, () => {
      for (const { shape, points } of SPECS) {
        const spec = large(id, shape, points)
        const layers = buildRoofBars(spec)
        expect(layers).toHaveLength(bars!.length)
        const lowest = Math.min(...roofSheets(spec).flatMap((s) => [0, 0.25, 0.5, 0.75, 1].flatMap((f) => [0, 1].map((v) => s.at(f, v, 0)[1]))))
        for (const { layer, pieces } of layers) {
          const m = pieces.matrices
          expect(m.length / 16).toBeGreaterThan(100)
          expect(m.length / 16).toBeLessThanOrEqual(MAX_PIECES)
          expect(m.every(Number.isFinite)).toBe(true)
          let longest = 0
          for (let i = 0; i < m.length; i += 16) {
            const [a, b] = ends(m, i)
            longest = Math.max(longest, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
            expect(Math.min(a[1], b[1])).toBeGreaterThan(lowest - 0.5)
          }
          // No bar jumps over the field or from one end of the ring to the other.
          expect(longest).toBeLessThan(30)
          expect(layer.colors.length).toBeGreaterThan(Math.max(...pieces.tones) - 1e-6)
        }
      }
    })
  }

  for (const design of CROWNED) {
    it(`${design.id} ${design.name}: over the roof or outside the stadium, inside its own extent`, () => {
      for (const { shape, points } of SPECS) {
        const spec = large(design.id, shape, points)
        const crown = buildRoofCrown(spec)!
        const sheets = roofSheets(spec)
        const outline = stadiumOutline(spec, sheets).map(([x, z]) => Math.hypot(x, z))
        const edge = Math.min(...sheets.flatMap((s) => [0, 0.5, 1].flatMap((f) => [0, 1].map((v) => s.at(f, v, 0)[1]))))
        const m = crown.pieces.matrices
        expect(m.length / 16).toBeLessThanOrEqual(MAX_PIECES)
        for (let i = 0; i < m.length; i += 16) {
          for (const [x, y, z] of ends(m, i)) {
            expect(y).toBeLessThanOrEqual(crown.top + 1e-3)
            expect(Math.abs(x)).toBeLessThanOrEqual(crown.halfX + 1e-3)
            expect(Math.abs(z)).toBeLessThanOrEqual(crown.halfZ + 1e-3)
            // Anything under the roof stands outside the stadium.
            if (y < edge - 1.5) expect(Math.hypot(x, z)).toBeGreaterThan(Math.min(...outline))
          }
        }
        expect(stadiumBounds(spec).height).toBeGreaterThanOrEqual(crown.top)
      }
    })
  }

  it('the cables stay over the roof of the same design', () => {
    for (const { id } of CROWNED) {
      const spec = large(id)
      const m = buildRoofCrown(spec)!.pieces.matrices
      for (const sheet of roofSheets(spec).filter((s) => s.placement.kind === 'side')) {
        const inside = (x: number, z: number) => {
          // The place of the sheet under (x, z): the sides of this stadium are straight.
          const [a, b, c] = [sheet.at(0, 0, 0), sheet.at(1, 0, 0), sheet.at(0, 1, 0)]
          const along = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? (x - a[0]) / (b[0] - a[0]) : (z - a[2]) / (b[2] - a[2])
          const deep = Math.abs(c[2] - a[2]) > Math.abs(c[0] - a[0]) ? (z - a[2]) / (c[2] - a[2]) : (x - a[0]) / (c[0] - a[0])
          return along > 0 && along < 1 && deep > 0.02 && deep < 0.98 ? sheet.at(along, deep, 0)[1] : null
        }
        for (let i = 0; i < m.length; i += 16) {
          const [a, b] = ends(m, i)
          for (let k = 0; k <= 10; k++) {
            const p = a.map((v, axis) => v + ((b[axis] - v) * k) / 10)
            const under = inside(p[0], p[2])
            if (under !== null) expect(p[1]).toBeGreaterThan(under)
          }
        }
      }
    }
  })

  it('an arch stands on two pillars; without the long sides there is none', () => {
    const spec = large('c29')
    const crown = buildRoofCrown(spec)!
    expect(crown.span).toBeGreaterThan(200)
    spec.roof.sectionCoverage = { east: 'none', west: 'none' }
    expect(buildRoofCrown(spec)!.pieces.tones).toHaveLength(0)
  })

  it('no template and no shape of the large stadium gets a roof that can not be built', () => {
    for (const { id } of ROOFS) {
      for (const shape of SHAPES) expect(checkRoofShape(large(id, shape)).filter((r) => r.level === 'block')).toEqual([])
    }
  })

  it('the retractable roof does not go with a tall structure', () => {
    const spec = large('c29')
    spec.roof.retractable = { closed: true }
    expect(specFromJson(specToJson(spec)).ok).toBe(false)
    spec.roof.design = 'c31'
    expect(specFromJson(specToJson(spec)).ok).toBe(true)
  })
})

describe('systems (REFERENCIAS.md §5)', () => {
  it('the design or the added structure, whichever reaches farther', () => {
    expect(roofSystem({ style: 'flat' })).toBe('none')
    expect(roofSystem({ style: 'catalog', design: 'c28' })).toBe('masts')
    expect(roofSystem({ style: 'catalog', design: 'c28', structure: 'truss' })).toBe('truss')
    expect(roofSystem({ style: 'catalog', design: 'c36', structure: 'masts' })).toBe('iris')
    expect(roofSystem({ style: 'catalog', design: 'c26', structure: 'truss' })).toBe('wheel')
  })

  it('a wheel is measured by its diameter, an arch by its span', () => {
    for (const [id, text] of [['c26', 'de diâmetro'], ['c29', 'de vão']] as const) {
      const spec = large(id)
      expect(checkRoofShape(spec)).toEqual([])
      spec.field = { ...spec.field, length: 250 }
      const [result] = checkRoofShape(spec)
      expect(result).toMatchObject({ id: 'roof-span' })
      expect(result.message).toContain(text)
    }
  })
})

describe('choices of the user', () => {
  it('unknown design, or a catalogue roof without a design: refused', () => {
    const spec = createDefaultSpec()
    const read = (roof: object) => specFromJson(JSON.stringify({ ...spec, roof: { ...spec.roof, ...roof } })).ok
    expect(read({ style: 'catalog', design: 'c09', main: '#112233' })).toBe(true)
    expect(read({ style: 'catalog', design: 'c99' })).toBe(false)
    expect(read({ style: 'catalog' })).toBe(false)
    expect(read({ style: 'flat', design: 'c09' })).toBe(false)
  })

  it('the points of a design are added to the ones of the user', () => {
    const wing = roofLook({ style: 'catalog', design: 'c16' }) as RoofDesign
    const height = (points?: StadiumSpec['roof']['points']) => roofWarp(large('c16', 'rounded', points))!.points.height
    expect(height()).toEqual(wing.shape!.height)
    expect(height(POINTS)).toEqual(POINTS.height.map((v, i) => v + wing.shape!.height![i]))
  })
})
