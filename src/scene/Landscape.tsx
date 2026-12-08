// The distant landscape (phase 20, step 2): buildings, mountains, dunes, hills, trees and the
// sea, from core/landscape.ts. Every kind of piece is one InstancedMesh of a unit shape (base on
// the ground), so thousands of pieces cost a handful of draw calls. It only draws.

import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  type InstancedMesh,
  type Material,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { buildLandscape, type LandscapePiece, LOW_QUALITY_AMOUNT } from '../core/landscape'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { createBuildingMaterial } from './buildingMaterial'
import { nightAmount } from './nightAmount'

// Unit shapes, 1 x 1 x 1, with the base at y = 0.
const BOX = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
const PEAK = new ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0)
const DOME = new SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1)
const TRUNK = new CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0)
const ROUND_CROWN = new SphereGeometry(0.5, 8, 6).translate(0, 0.5, 0)
const PINE_CROWN = new ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0)

const PLAIN = new MeshLambertMaterial({ color: '#ffffff' })

/** The sea (coast): from its start to the edge of the ground (Field.tsx, 12 km wide). */
const SEA_EDGE = 6000
const SEA_Y = 0.01

function Pieces({ pieces, geometry, material }: { pieces: readonly LandscapePiece[]; geometry: BufferGeometry; material: Material }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new Matrix4()
    const turn = new Quaternion()
    const up = new Vector3(0, 1, 0)
    const color = new Color()
    pieces.forEach((p, i) => {
      matrix.compose(new Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(up, p.angle), new Vector3(p.width, p.height, p.depth))
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.set(p.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [pieces])
  if (pieces.length === 0) return null
  return <instancedMesh key={pieces.length} ref={ref} args={[geometry, material, pieces.length]} />
}

export default function Landscape() {
  const environment = useStadiumStore((state) => state.spec.surroundings?.environment)
  const low = useViewStore((state) => state.quality === 'low')
  // Rebuilt only when the environment or the quality change.
  const landscape = useMemo(() => buildLandscape(environment, low ? LOW_QUALITY_AMOUNT : 1), [environment, low])
  const buildings = useMemo(() => createBuildingMaterial(), [])
  useEffect(() => () => buildings.material.dispose(), [buildings])

  useFrame(() => {
    buildings.night.value = nightAmount.current
  })

  if (!environment) return null
  const seaLength = landscape.seaStart === null ? 0 : SEA_EDGE - landscape.seaStart
  return (
    <group>
      <Pieces pieces={landscape.buildings} geometry={BOX} material={buildings.material} />
      <Pieces pieces={landscape.blocks} geometry={BOX} material={PLAIN} />
      <Pieces pieces={landscape.peaks} geometry={PEAK} material={PLAIN} />
      <Pieces pieces={landscape.domes} geometry={DOME} material={PLAIN} />
      <Pieces pieces={landscape.trunks} geometry={TRUNK} material={PLAIN} />
      <Pieces pieces={landscape.roundCrowns} geometry={ROUND_CROWN} material={PLAIN} />
      <Pieces pieces={landscape.pineCrowns} geometry={PINE_CROWN} material={PLAIN} />
      {landscape.seaStart !== null && (
        <mesh position={[0, SEA_Y, landscape.seaStart + seaLength / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[SEA_EDGE * 2, seaLength]} />
          <meshPhongMaterial color="#2c6b8e" specular="#9cc3dd" shininess={60} />
        </mesh>
      )}
    </group>
  )
}
