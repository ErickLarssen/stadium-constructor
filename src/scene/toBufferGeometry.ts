// Turns triangle data from src/core (plain number arrays) into a three.js geometry.

import { BufferAttribute, BufferGeometry } from 'three'
import type { MeshData } from '../core/meshBuilder'

export function toBufferGeometry(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 3))
  // Lets three.js skip the mesh when it is off-screen.
  geometry.computeBoundingSphere()
  return geometry
}
