// Pieces of scenery drawn as InstancedMeshes (phase 20): the distant landscape (Landscape.tsx)
// and the elements around the stadium (SurroundingElements.tsx). Each list of pieces
// (core/landscape.ts LandscapePiece: position, turn, size, color) becomes one InstancedMesh of
// a unit shape.

import { useLayoutEffect, useRef } from 'react'
import { type BufferGeometry, Color, type InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from 'three'
import type { LandscapePiece } from '../core/landscape'

export function Pieces({ pieces, geometry, material }: { pieces: readonly LandscapePiece[]; geometry: BufferGeometry; material: Material }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new Matrix4()
    const turn = new Quaternion()
    const up = new Vector3(0, 1, 0)
    const color = new Color()
    pieces.forEach((p, i) => {
      matrix.compose(new Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(up, p.angle), new Vector3(p.width, p.height, p.depth))
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.set(p.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [pieces])
  if (pieces.length === 0) return null
  return <instancedMesh key={pieces.length} ref={ref} args={[geometry, material, pieces.length]} />
}
