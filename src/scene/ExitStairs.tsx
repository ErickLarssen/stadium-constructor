// The outside stair towers at the four corners (core/exitStairs.ts). World coordinates.
// Two InstancedMeshes of one unit box: concrete and railings. It only draws.

import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, type InstancedMesh } from 'three'
import { buildStairTowers } from '../core/exitStairs'
import { useStadiumStore } from '../store/useStadiumStore'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const CONCRETE_COLOR = '#b3afa6'
const RAIL_COLOR = '#8a8f96'

function BoxInstances({ matrices, color }: { matrices: Float32Array; color: string }) {
  const count = matrices.length / 16
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  if (count === 0) return null
  return (
    <instancedMesh key={count} ref={ref} args={[UNIT_BOX, undefined, count]}>
      <meshLambertMaterial color={color} />
    </instancedMesh>
  )
}

export default function ExitStairs() {
  const exits = useStadiumStore((state) => state.spec.exits)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  // Rebuilt only when the stands or the choice change.
  const towers = useMemo(() => buildStairTowers({ exits, tiers, field, layout }), [exits, tiers, field, layout])
  if (!exits) return null
  return (
    <>
      <BoxInstances matrices={towers.concrete} color={CONCRETE_COLOR} />
      <BoxInstances matrices={towers.rails} color={RAIL_COLOR} />
    </>
  )
}
