// The distant landscape (phase 20, step 2): buildings, mountains, dunes, hills, trees and the
// sea, from core/landscape.ts. Every kind of piece is one InstancedMesh of a unit shape (base on
// the ground), so thousands of pieces cost a handful of draw calls. It only draws.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { MeshLambertMaterial } from 'three'
import { cityOutskirts } from '../core/city'
import { buildLandscape, LOW_QUALITY_AMOUNT } from '../core/landscape'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { createBuildingMaterial, setBuildingNight } from './buildingMaterial'
import { Pieces } from './InstancedPieces'
import { BOX, DOME, PEAK, PINE_CROWN, PLAIN, ROUND_CROWN, TRUNK } from './instancedShapes'
import { nightAmount } from './nightAmount'

/** The sea (coast): from its start to the edge of the ground (Field.tsx, 12 km wide). */
const SEA_EDGE = 6000
const SEA_Y = 0.01

export default function Landscape() {
  const environment = useStadiumStore((state) => state.spec.surroundings?.environment)
  const low = useViewStore((state) => state.quality === 'low')
  // Rebuilt only when the environment or the quality change.
  const landscape = useMemo(() => buildLandscape(environment, low ? LOW_QUALITY_AMOUNT : 1), [environment, low])
  // In the city, the outskirts between the city around the stadium and the landscape (phase 34, step 4).
  const outskirts = useMemo(() => (environment === 'city' ? cityOutskirts(low ? LOW_QUALITY_AMOUNT : 1) : null), [environment, low])
  const buildings = useMemo(() => createBuildingMaterial(), [])
  useEffect(() => () => buildings.dispose(), [buildings])
  // Read through a ref inside useFrame (like LedFacade), not changed during render.
  const buildingsRef = useRef<MeshLambertMaterial | null>(null)
  useEffect(() => {
    buildingsRef.current = buildings
  }, [buildings])

  useFrame(() => {
    if (buildingsRef.current) setBuildingNight(buildingsRef.current, nightAmount.current)
  })

  if (!environment) return null
  const seaLength = landscape.seaStart === null ? 0 : SEA_EDGE - landscape.seaStart
  return (
    // No shadows far away: the sun's shadow only covers the stadium (photo mode).
    <group userData={{ noShadow: true }}>
      <Pieces pieces={landscape.buildings} geometry={BOX} material={buildings} />
      <Pieces pieces={landscape.blocks} geometry={BOX} material={PLAIN} />
      <Pieces pieces={landscape.peaks} geometry={PEAK} material={PLAIN} />
      <Pieces pieces={landscape.domes} geometry={DOME} material={PLAIN} />
      <Pieces pieces={landscape.trunks} geometry={TRUNK} material={PLAIN} />
      <Pieces pieces={landscape.roundCrowns} geometry={ROUND_CROWN} material={PLAIN} />
      <Pieces pieces={landscape.pineCrowns} geometry={PINE_CROWN} material={PLAIN} />
      {outskirts && (
        <group name="outskirts">
          <Pieces pieces={outskirts.slabs} geometry={BOX} material={PLAIN} />
          <Pieces pieces={outskirts.bodies} geometry={BOX} material={buildings} />
          {!low && <Pieces pieces={outskirts.roofs} geometry={BOX} material={PLAIN} />}
        </group>
      )}
      {landscape.seaStart !== null && (
        <mesh position={[0, SEA_Y, landscape.seaStart + seaLength / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[SEA_EDGE * 2, seaLength]} />
          <meshPhongMaterial color="#2c6b8e" specular="#9cc3dd" shininess={60} />
        </mesh>
      )}
    </group>
  )
}
