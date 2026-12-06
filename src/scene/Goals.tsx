// The two goals, one at each end of the field (core/goalGeometry.ts).
// Both use the same shapes: built once per net style, and old ones are disposed.

import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three'
import { buildGoal } from '../core/goalGeometry'
import { DEFAULT_GOALS } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

const FRAME_COLOR = '#ffffff'
const SUPPORT_COLOR = '#8a8f96'

export default function Goals() {
  const length = useStadiumStore((state) => state.spec.field.length)
  const { netStyle, netColor } = useStadiumStore((state) => state.spec.goals ?? DEFAULT_GOALS)

  const parts = useMemo(() => {
    const data = buildGoal(netStyle)
    const lines = new BufferGeometry()
    lines.setAttribute('position', new BufferAttribute(data.netLines, 3))
    lines.computeBoundingSphere()
    return { frame: toBufferGeometry(data.frame), supports: toBufferGeometry(data.supports), net: toBufferGeometry(data.net), lines }
  }, [netStyle])
  useEffect(
    () => () => {
      parts.frame.dispose()
      parts.supports.dispose()
      parts.net.dispose()
      parts.lines.dispose()
    },
    [parts],
  )

  // North goal at +X (net toward +X); the south one turned around.
  return (
    <>
      {[1, -1].map((side) => (
        <group key={side} position={[(side * length) / 2, 0, 0]} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
          <mesh geometry={parts.frame}>
            <meshLambertMaterial color={FRAME_COLOR} />
          </mesh>
          <mesh geometry={parts.supports}>
            <meshLambertMaterial color={SUPPORT_COLOR} />
          </mesh>
          <mesh geometry={parts.net} renderOrder={1}>
            <meshBasicMaterial color={netColor} transparent opacity={0.18} side={DoubleSide} depthWrite={false} />
          </mesh>
          <lineSegments geometry={parts.lines}>
            <lineBasicMaterial color={netColor} transparent opacity={0.7} />
          </lineSegments>
        </group>
      ))}
    </>
  )
}
