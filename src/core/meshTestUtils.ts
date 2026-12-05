// Helpers shared by the geometry tests (not used by the app).
import type { MeshData } from './meshBuilder'

/** True when every triangle faces the same way as its stored normal (so it is visible from outside). */
export function allTrianglesFaceTheirNormals({ positions, normals }: MeshData): boolean {
  for (let i = 0; i < positions.length; i += 9) {
    const ab = [positions[i + 3] - positions[i], positions[i + 4] - positions[i + 1], positions[i + 5] - positions[i + 2]]
    const ac = [positions[i + 6] - positions[i], positions[i + 7] - positions[i + 1], positions[i + 8] - positions[i + 2]]
    const facing = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
    if (facing[0] * normals[i] + facing[1] * normals[i + 1] + facing[2] * normals[i + 2] <= 0) return false
  }
  return true
}

/** Min and max of each coordinate (x, y, z). */
export function meshBounds({ positions }: MeshData) {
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
