// The helical ramps at the four corners (core/exitRamps.ts): one mesh, in world coordinates. It only draws.

import { useEffect, useMemo } from 'react'
import { buildExitRamps } from '../core/exitRamps'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

const CONCRETE_COLOR = '#b3afa6'

export default function ExitRamps() {
  const exits = useStadiumStore((state) => state.spec.exits)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const facade = useStadiumStore((state) => state.spec.facade)
  // Rebuilt only when the stands or the choice change.
  const ramps = useMemo(() => toBufferGeometry(buildExitRamps({ exits, tiers, field, layout, facade })), [exits, tiers, field, layout, facade])
  useEffect(() => () => ramps.dispose(), [ramps])
  if (!exits) return null
  return (
    <mesh geometry={ramps}>
      <meshLambertMaterial color={CONCRETE_COLOR} />
    </mesh>
  )
}
