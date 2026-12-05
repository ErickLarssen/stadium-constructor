// Draws the roof: one piece over each side and corner that has stands.
// The slab uses the roof color; the back wall under it uses the club primary color.
// It only draws: where each piece goes and its triangles come from core/roofGeometry.ts.
// Geometry is rebuilt only when the tiers, the field, the coverage (general or per section) or the shape change
// (changing only the color does not rebuild it), and old geometry is disposed.

import { useEffect, useMemo } from 'react'
import { buildSectionRoofParts, stadiumRoofSpans } from '../core/roofGeometry'
import { resolvePlanLayout } from '../core/sectionPlan'
import { sectionTransform } from '../core/standGeometry'
import { resolveTiers } from '../core/tierLayout'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

export default function Roof() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const coverage = useStadiumStore((state) => state.spec.roof.coverage)
  const sectionCoverage = useStadiumStore((state) => state.spec.roof.sectionCoverage)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const color = useStadiumStore((state) => state.spec.roof.color)
  const wallColor = useStadiumStore((state) => state.spec.meta.colors.primary)

  const pieces = useMemo(() => {
    const resolved = resolveTiers(tiers)
    const layout = resolvePlanLayout({ layout: layoutSpec, tiers, field })
    return stadiumRoofSpans(resolved, { coverage, sectionCoverage }, layout.shape).map(({ placement, span }) => {
      const data = buildSectionRoofParts(placement, span, field, layout)
      return {
        placement,
        slab: toBufferGeometry(data.slab),
        backWall: toBufferGeometry(data.backWall),
        transform: sectionTransform(placement, field),
      }
    })
  }, [tiers, field, coverage, sectionCoverage, layoutSpec])

  // Free the old geometries from GPU memory when they are replaced or removed.
  useEffect(
    () => () =>
      pieces.forEach((piece) => {
        piece.slab.dispose()
        piece.backWall.dispose()
      }),
    [pieces],
  )

  return (
    <group>
      {pieces.map(({ placement, slab, backWall, transform }) => (
        <group
          key={placement.kind === 'side' ? placement.side : placement.corner}
          position={transform.position}
          rotation={[0, transform.rotationY, 0]}
        >
          <mesh geometry={slab}>
            <meshLambertMaterial color={color} />
          </mesh>
          <mesh geometry={backWall}>
            <meshLambertMaterial color={wallColor} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
