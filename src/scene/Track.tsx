// Draws the athletics track (oval stadiums only): running surface (track color),
// white lane lines and the grass inside the track. Shapes come from core/track.ts.
// The geometry never changes (a standard 400 m track), so it is built once.

import { useEffect, useMemo } from 'react'
import { hasTrack } from '../core/ovalLayout'
import { buildTrackParts } from '../core/track'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

/** Same dark green as the runoff strip around the pitch (scene/Field.tsx). */
const INFIELD_COLOR = '#2f6b2a'

export default function Track() {
  const visible = useStadiumStore((state) => hasTrack(state.spec))
  const color = useStadiumStore((state) => state.spec.layout.track.color)

  const parts = useMemo(() => {
    const data = buildTrackParts()
    return {
      surface: toBufferGeometry(data.surface),
      lines: toBufferGeometry(data.lines),
      infield: toBufferGeometry(data.infield),
    }
  }, [])
  // Free the geometries from GPU memory when the scene goes away.
  useEffect(
    () => () => {
      parts.surface.dispose()
      parts.lines.dispose()
      parts.infield.dispose()
    },
    [parts],
  )

  if (!visible) return null
  return (
    <group>
      <mesh geometry={parts.infield}>
        <meshLambertMaterial color={INFIELD_COLOR} />
      </mesh>
      <mesh geometry={parts.surface}>
        <meshLambertMaterial color={color} />
      </mesh>
      <mesh geometry={parts.lines}>
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  )
}
