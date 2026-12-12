// The facade style (core/facadeStyles.ts gives the skin and the pieces). One mesh for the skin
// and one InstancedMesh for the pieces (cushions, truss bars or glass frame). Recomputed only
// when the stadium changes; textures are made once.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, FrontSide, type InstancedMesh, SphereGeometry } from 'three'
import { buildFacadePieces, facadeColor } from '../core/facadeStyles'
import { envelopeWall, skinMesh } from '../core/facadeSkin'
import { useStadiumStore } from '../store/useStadiumStore'
import { useSkinSpec } from './useSkinSpec'
import { toBufferGeometry } from './toBufferGeometry'
import { concreteTexture, metalTexture } from './facadeTextures'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const CUSHION = new SphereGeometry(0.5, 14, 8)
const FRAME_COLOR = '#3a3f46'
const DARK_WALL = '#2b2e33'

export default function Facade() {
  const skinSpec = useSkinSpec()
  const facade = useStadiumStore((state) => state.spec.facade)
  const colors = useStadiumStore((state) => state.spec.meta.colors)

  const data = useMemo(() => buildFacadePieces({ ...skinSpec, facade }), [skinSpec, facade])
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

  // The envelope wall (phase 29): it stands on its own, so it is seen from the inside too. A glass
  // one has no wall behind the glass.
  const glass = facade?.style === 'glass'
  const wall = useMemo(() => {
    if (!skinSpec.envelope || glass) return null
    const mesh = envelopeWall(skinSpec)
    return mesh.positions.length === 0 ? null : toBufferGeometry(mesh)
  }, [skinSpec, glass])
  useEffect(() => () => wall?.dispose(), [wall])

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

  // Without a style, the envelope is painted in the club primary color, like the wall of the stands.
  const wallMesh = wall && (
    <mesh geometry={wall}>
      <meshLambertMaterial color={facade ? facadeColor(facade, colors) : colors.primary} />
    </mesh>
  )
  if (!facade || !skin) return wallMesh
  const color = facadeColor(facade, colors)
  const count = data.pieces.length / 16
  return (
    <group>
      {wallMesh}
      <mesh geometry={skin}>
        {facade.style === 'concrete' && <meshLambertMaterial key="concrete" map={concrete} color={color} />}
        {facade.style === 'metal' && <meshLambertMaterial key="metal" map={metal} color={color} />}
        {facade.style === 'cushions' && <meshLambertMaterial key="cushions" color={FRAME_COLOR} />}
        {facade.style === 'truss' && <meshLambertMaterial key="truss" color={DARK_WALL} />}
        {facade.style === 'glass' && <meshLambertMaterial key="glass" color={color} transparent opacity={0.55} depthWrite={false} side={skinSpec.envelope ? DoubleSide : FrontSide} />}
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
