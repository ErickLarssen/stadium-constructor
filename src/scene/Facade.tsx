// The facade style (core/facadeStyles.ts gives the skin and the pieces). One mesh for the skin
// and one InstancedMesh for the pieces (cushions, truss bars or glass frame). Recomputed only
// when the stadium changes; textures are made once.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, type InstancedMesh, SphereGeometry } from 'three'
import { buildFacadePieces, facadeColor } from '../core/facadeStyles'
import { skinMesh } from '../core/facadeSkin'
import { useStadiumStore } from '../store/useStadiumStore'
import { concreteTexture, metalTexture } from './facadeTextures'
import SurfaceMaterial from './SurfaceMaterial'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const CUSHION = new SphereGeometry(0.5, 14, 8)
const FRAME_COLOR = '#3a3f46'
const DARK_WALL = '#2b2e33'

export default function Facade() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const colors = useStadiumStore((state) => state.spec.meta.colors)

  // Over a street (phase 32) the facade starts at the clearance height.
  const site = useStadiumStore((state) => state.spec.site)
  const data = useMemo(() => buildFacadePieces({ tiers, field, layout, roof, facade, site }), [tiers, field, layout, roof, facade, site])
  const skin = useMemo(() => {
    if (data.sections.length === 0) return null
    const mesh = skinMesh(data.sections)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(mesh.normals, 3))
    geometry.setAttribute('uv', new BufferAttribute(mesh.uvs, 2))
    geometry.computeBoundingSphere()
    return geometry
  }, [data])
  useEffect(() => () => skin?.dispose(), [skin])

  const concrete = useMemo(() => concreteTexture(), [])
  const metal = useMemo(() => metalTexture(), [])
  useEffect(
    () => () => {
      concrete.dispose()
      metal.dispose()
    },
    [concrete, metal],
  )

  const piecesRef = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = piecesRef.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(data.pieces)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [data])

  if (!facade || !skin) return null
  const color = facadeColor(facade, colors)
  const count = data.pieces.length / 16
  return (
    <group>
      <mesh geometry={skin}>
        {facade.style === 'concrete' && <SurfaceMaterial key="concrete" surface="concrete" map={concrete} color={color} />}
        {facade.style === 'metal' && <SurfaceMaterial key="metal" surface="steel" map={metal} color={color} />}
        {facade.style === 'cushions' && <meshLambertMaterial key="cushions" color={FRAME_COLOR} />}
        {facade.style === 'truss' && <meshLambertMaterial key="truss" color={DARK_WALL} />}
        {facade.style === 'glass' && <SurfaceMaterial key="glass" surface="glass" color={color} transparent opacity={0.55} depthWrite={false} />}
      </mesh>
      {count > 0 && (
        <instancedMesh key={`${facade.style}${count}`} ref={piecesRef} args={[facade.style === 'cushions' ? CUSHION : UNIT_BOX, undefined, count]}>
          {facade.style === 'cushions' ? (
            <meshLambertMaterial color={color} transparent opacity={0.92} />
          ) : (
            <meshLambertMaterial color={facade.style === 'glass' ? FRAME_COLOR : color} />
          )}
        </instancedMesh>
      )}
    </group>
  )
}
