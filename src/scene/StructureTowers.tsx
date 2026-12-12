// Structural towers (core/structureTowers.ts says where): concrete cylinders, or lattice bars,
// and steel beams to the roof. Two InstancedMeshes; recomputed only when the stadium changes.

import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CylinderGeometry, type InstancedMesh } from 'three'
import { buildStructureTowers } from '../core/structureTowers'
import { useStadiumStore } from '../store/useStadiumStore'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const UNIT_CYLINDER = new CylinderGeometry(0.5, 0.5, 1, 32, 1)
const CONCRETE = '#b8b5ad'
const STEEL = '#5c636b'

/** Writes a list of matrices into an InstancedMesh. */
function useInstances(matrices: Float32Array) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  return ref
}

export default function StructureTowers() {
  const facade = useStadiumStore((state) => state.spec.facade)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const towers = useStadiumStore((state) => state.spec.towers)
  const data = useMemo(() => buildStructureTowers({ facade, tiers, field, layout, roof, towers }), [facade, tiers, field, layout, roof, towers])
  const cylinders = useInstances(data.cylinders)
  const bars = useInstances(data.bars)
  const cylinderCount = data.cylinders.length / 16
  const barCount = data.bars.length / 16
  return (
    <group>
      {cylinderCount > 0 && (
        <instancedMesh key={`c${cylinderCount}`} ref={cylinders} args={[UNIT_CYLINDER, undefined, cylinderCount]}>
          <meshLambertMaterial color={CONCRETE} />
        </instancedMesh>
      )}
      {barCount > 0 && (
        <instancedMesh key={`b${barCount}`} ref={bars} args={[UNIT_BOX, undefined, barCount]}>
          <meshLambertMaterial color={STEEL} />
        </instancedMesh>
      )}
    </group>
  )
}
