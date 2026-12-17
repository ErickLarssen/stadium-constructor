import { describe, expect, it } from 'vitest'
import { nearTrees, placeTree, TREE_NEAR, TREE_SPECIES, TREE_SPECIES_LIST, TREE_TRIANGLES, treeShape, treeTriangles, type Vec3 } from './treeShape'
import { randomSequence } from './landscape'

const same = (a: Vec3, b: Vec3) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
/** Whether p lies on the segment from a to b. */
function onSegment(p: Vec3, a: Vec3, b: Vec3): boolean {
  const ab = [0, 1, 2].map((i) => b[i] - a[i])
  const t = [0, 1, 2].reduce((s, i) => s + (p[i] - a[i]) * ab[i], 0) / ab.reduce((s, v) => s + v * v, 0)
  return t >= -1e-9 && t <= 1 + 1e-9 && same(p, [0, 1, 2].map((i) => a[i] + ab[i] * t) as Vec3)
}

describe('tree shapes (phase 34, step 3)', () => {
  for (const species of TREE_SPECIES_LIST) {
    it(`${species}: fits its height and crown, wood connected from the ground, leaves on, light enough, the same every time`, () => {
      const shape = treeShape(species)
      const radius = TREE_SPECIES[species].crownRatio / 2
      const points: Vec3[] = [
        ...shape.branches.flatMap((b) => [b.from, b.to]),
        ...shape.cards.flatMap((c) => [-1, 1].flatMap((s) => [-1, 1].map((t): Vec3 => [0, 1, 2].map((i) => c.at[i] + c.u[i] * s + c.v[i] * t) as Vec3))),
      ]
      for (const [x, y, z] of points) {
        expect(Math.hypot(x, z)).toBeLessThanOrEqual(radius + 0.02)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(1 + 1e-9)
      }
      // Every piece of wood starts on the ground or on an earlier one.
      shape.branches.forEach((b, i) => {
        expect(same(b.from, [0, 0, 0]) || shape.branches.slice(0, i).some((o) => onSegment(b.from, o.from, o.to))).toBe(true)
        expect(b.r1).toBeLessThanOrEqual(b.r0)
      })
      expect(shape.branches.length).toBeGreaterThanOrEqual(4)
      expect(shape.cards.length).toBeGreaterThanOrEqual(20)
      expect(treeTriangles(shape)).toBeLessThanOrEqual(TREE_TRIANGLES)
      expect(treeShape(species)).toEqual(shape)
    })
  }

  it('places a tree within its species sizes', () => {
    const random = randomSequence(5)
    for (const species of TREE_SPECIES_LIST) {
      const near = placeTree(100, 50, species, random)
      const [h0, h1] = TREE_SPECIES[species].height
      expect(near.height).toBeGreaterThanOrEqual(h0)
      expect(near.height).toBeLessThanOrEqual(h1)
      expect(near.crown / near.height).toBeCloseTo(TREE_SPECIES[species].crownRatio, 0)
    }
  })

  it('draws with branches and leaves only the trees near the camera (step 4)', () => {
    const random = randomSequence(9)
    const trees = [0, 100, 159, 161, 400].map((x) => ({ ...placeTree(x, 0, 'broad', random), height: 10 }))
    // Camera at the middle height of the trees, on the line of the trees.
    expect(nearTrees(trees, 0, 5, 0)).toEqual([true, true, true, false, false])
    // From high above, the same trees are farther.
    expect(nearTrees(trees, 0, 5 + TREE_NEAR, 0)).toEqual([true, false, false, false, false])
  })
})
