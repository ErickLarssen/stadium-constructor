// The rails of a standing sector (phase 27, step 4): one InstancedMesh, one rail piece per place.
import { useLayoutEffect, useRef } from 'react'
import type { InstancedMesh } from 'three'
import { MATRIX_SIZE } from '../core/seatLayout'
import { buildStandingRailModel } from '../core/seatModels'
import { toBufferGeometry } from './toBufferGeometry'

/** Made once and shared by every standing sector; never disposed (it lives as long as the page). */
const RAIL_GEOMETRY = toBufferGeometry(buildStandingRailModel())
const RAIL_COLOR = '#9aa0a6'

export default function StandingRails({ matrices }: { matrices: Float32Array }) {
  const ref = useRef<InstancedMesh>(null)
  const count = matrices.length / MATRIX_SIZE
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  if (count === 0) return null
  return (
    // key: a new mesh when the number of places changes (its size is fixed when created).
    <instancedMesh key={count} ref={ref} args={[RAIL_GEOMETRY, undefined, count]}>
      <meshLambertMaterial color={RAIL_COLOR} />
    </instancedMesh>
  )
}
