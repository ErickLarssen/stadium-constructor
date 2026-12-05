import { describe, expect, it } from 'vitest'
import { extrudeProfile, mergeMeshData, type ProfilePoint, sweepProfile, TriangleBuilder } from './meshBuilder'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'

// A 2 m deep, 1 m tall box seen from the side, starting 10 m from the field line.
const box: ProfilePoint[] = [
  [10, 0],
  [12, 0],
  [12, 1],
  [10, 1],
]

describe('extrudeProfile', () => {
  const out = new TriangleBuilder()
  extrudeProfile(out, box, 20)
  const mesh = out.build()

  it('builds a closed box: 4 long faces + 2 end caps', () => {
    // 4 quads (8 triangles) + 2 caps of 2 triangles each
    expect(mesh.positions.length / 9).toBe(12)
  })

  it('stretches the profile along u, centered on 0', () => {
    const { min, max } = meshBounds(mesh)
    expect(min).toEqual([-10, 0, 10])
    expect(max).toEqual([10, 1, 12])
  })

  it('makes every face point outward', () => {
    expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
  })

  it('works whatever the order of the profile points', () => {
    const reversed = new TriangleBuilder()
    extrudeProfile(reversed, [...box].reverse(), 20)
    expect(allTrianglesFaceTheirNormals(reversed.build())).toBe(true)
  })
})

describe('sweepProfile', () => {
  const out = new TriangleBuilder()
  sweepProfile(out, box, 8)
  const mesh = out.build()

  it('builds 4 faces per slice + 2 end caps', () => {
    expect(mesh.positions.length / 9).toBe(8 * 4 * 2 + 2 * 2)
  })

  it('stays in the quarter ring between radius 10 and 12', () => {
    const { positions } = mesh
    for (let i = 0; i < positions.length; i += 3) {
      const r = Math.hypot(positions[i], positions[i + 2])
      expect(r).toBeGreaterThan(10 * Math.cos(Math.PI / 16) - 1e-6) // flat slices sit slightly inside the arc
      expect(r).toBeLessThanOrEqual(12 + 1e-6)
      expect(positions[i]).toBeGreaterThanOrEqual(-1e-6)
      expect(positions[i + 2]).toBeGreaterThanOrEqual(-1e-6)
    }
  })

  it('makes every face point outward', () => {
    expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
  })
})

describe('mergeMeshData', () => {
  it('joins meshes keeping every triangle', () => {
    const a = new TriangleBuilder()
    extrudeProfile(a, box, 4)
    const b = new TriangleBuilder()
    sweepProfile(b, box, 2)
    const merged = mergeMeshData([a.build(), b.build()])
    expect(merged.positions.length).toBe(a.positions.length + b.positions.length)
    expect(merged.positions.slice(0, a.positions.length)).toEqual(new Float32Array(a.positions))
    expect(merged.normals.length).toBe(merged.positions.length)
  })
})
