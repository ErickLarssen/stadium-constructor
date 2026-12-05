// Draws the roof: one piece over each side and corner that has stands.
// It only draws: where each piece goes and its triangles come from core/roofGeometry.ts.
// Geometry is rebuilt only when the tiers, the field or the coverage change
// (changing only the color does not rebuild it), and old geometry is disposed.

import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry } from 'three'
import { buildSectionRoofGeometry, stadiumRoofSpans } from '../core/roofGeometry'
import { sectionTransform } from '../core/standGeometry'
import { resolveTiers } from '../core/tierLayout'
import { useStadiumStore } from '../store/useStadiumStore'

export default function Roof() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const coverage = useStadiumStore((state) => state.spec.roof.coverage)
  const color = useStadiumStore((state) => state.spec.roof.color)

  const pieces = useMemo(() => {
    const resolved = resolveTiers(tiers)
    return stadiumRoofSpans(resolved, coverage).map(({ placement, span }) => {
      const data = buildSectionRoofGeometry(placement, span, field)
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(data.positions, 3))
      geometry.setAttribute('normal', new BufferAttribute(data.normals, 3))
      geometry.computeBoundingSphere()
      return { placement, geometry, transform: sectionTransform(placement, field) }
    })
  }, [tiers, field, coverage])

  // Free the old geometries from GPU memory when they are replaced or removed.
  useEffect(() => () => pieces.forEach((piece) => piece.geometry.dispose()), [pieces])

  return (
    <group>
      {pieces.map(({ placement, geometry, transform }) => (
        <mesh
          key={placement.kind === 'side' ? placement.side : placement.corner}
          geometry={geometry}
          position={transform.position}
          rotation={[0, transform.rotationY, 0]}
        >
          <meshLambertMaterial color={color} />
        </mesh>
      ))}
    </group>
  )
}
