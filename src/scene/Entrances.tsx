// The entrances on the facade (phase 36, step 2; core/entrances.ts): the steel frame of every portal, the
// dark opening, the canopy and a plate with the letter of the gate in the club colors; step 3: the paving
// from every portal to its turnstiles and the fence gate; step 4: lamp posts (lit at night), benches and bins
// beside the paving. Every repeated piece is an InstancedMesh. Three InstancedMeshes and
// one small plane per letter plate; it only reads the spec. Placed inside StreetLevel, like the turnstiles.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CanvasTexture, type InstancedMesh, type MeshLambertMaterial, SRGBColorSpace } from 'three'
import { computeCapacity } from '../core/capacity'
import { useFrame } from '@react-three/fiber'
import { BENCH_COLOR } from '../core/city'
import { entranceBoxes, entrances, streetFurniture, walkways } from '../core/entrances'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'
import { useStadiumStore } from '../store/useStadiumStore'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
/**
 * A steel frame (the wall is often in the club color, so the frame stands out from it), a dark opening
 * (the hall inside, in shade) and a light canopy like the one over the turnstiles (a look).
 */
const FRAME_COLOR = '#7d8387'
const OPENING_COLOR = '#16191c'
const CANOPY_COLOR = '#e4e2dc'
/** Step 3: the paving of the walkways, warmer and lighter than the plaza, so the way in shows from above (a look). */
const WALK_COLOR = '#cdb994'
/** Step 4: dark steel lamp posts, their heads (warm light at night), the bins (a look); the benches as in the city squares. */
const POLE_COLOR = '#3b4044'
const HEAD_COLOR = '#d9d6cc'
const LAMP_LIGHT = '#ffe2a8'
const LAMP_GLOW = 1.6
const BIN_COLOR = '#4d5a46'
/** Pixels of a letter plate (a look: sharp enough seen from the street). */
const PLATE_PIXELS = 128

function Boxes({ matrices, color, lit = false }: { matrices: Float32Array; color: string; lit?: boolean }) {
  const count = matrices.length / 16
  const ref = useRef<InstancedMesh>(null)
  const material = useRef<MeshLambertMaterial>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  // Lamp heads: they glow as the night comes (nightAmount, moved by SceneLighting).
  useFrame(() => {
    if (lit && material.current) material.current.emissiveIntensity = nightAmount.current * LAMP_GLOW
  })
  if (count === 0) return null
  return (
    <instancedMesh key={count} ref={ref} args={[UNIT_BOX, undefined, count]}>
      <meshLambertMaterial ref={material} color={color} emissive={lit ? LAMP_LIGHT : '#000000'} emissiveIntensity={0} />
    </instancedMesh>
  )
}

/** A square plate in the second club color with the letter in the first (the wall is often the first). The caller disposes it. */
function plateTexture(letter: string, background: string, ink: string): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = PLATE_PIXELS
  canvas.height = PLATE_PIXELS
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = background
  ctx.fillRect(0, 0, PLATE_PIXELS, PLATE_PIXELS)
  ctx.fillStyle = ink
  ctx.font = `bold ${Math.round(PLATE_PIXELS * (letter.length > 1 ? 0.55 : 0.75))}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(letter, PLATE_PIXELS / 2, PLATE_PIXELS * 0.54)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function Plate({ letter, x, y, z, angle, size, background, ink }: { letter: string; x: number; y: number; z: number; angle: number; size: number; background: string; ink: string }) {
  const texture = useMemo(() => plateTexture(letter, background, ink), [letter, background, ink])
  useEffect(() => () => texture.dispose(), [texture])
  // A plane faces +z; turned so it faces out of the wall (angle 0 = +x).
  return (
    <mesh position={[x, y, z]} rotation={[0, Math.PI / 2 - angle, 0]}>
      <planeGeometry args={[size, size]} />
      <meshLambertMaterial map={texture} />
    </mesh>
  )
}

export default function Entrances() {
  const spec = useStadiumStore((state) => state.spec)
  const { primary, secondary } = spec.meta.colors
  const capacity = useMemo(() => (spec.operation?.entrances ? computeCapacity(spec) : 0), [spec])
  const boxes = useMemo(() => (spec.operation?.entrances ? entranceBoxes(entrances(spec, capacity)) : null), [spec, capacity])
  const walk = useMemo(() => (spec.operation?.entrances ? toBufferGeometry(walkways(spec, capacity)) : null), [spec, capacity])
  useEffect(() => () => walk?.dispose(), [walk])
  const furniture = useMemo(() => (spec.operation?.entrances ? streetFurniture(spec, capacity) : null), [spec, capacity])
  if (!boxes) return null
  return (
    <group>
      {walk && (
        <mesh geometry={walk}>
          <meshLambertMaterial color={WALK_COLOR} />
        </mesh>
      )}
      <Boxes matrices={boxes.frames} color={FRAME_COLOR} />
      <Boxes matrices={boxes.openings} color={OPENING_COLOR} />
      <Boxes matrices={boxes.canopies} color={CANOPY_COLOR} />
      {furniture && (
        <>
          <Boxes matrices={furniture.poles} color={POLE_COLOR} />
          <Boxes matrices={furniture.heads} color={HEAD_COLOR} lit />
          <Boxes matrices={furniture.benchSeats} color={BENCH_COLOR} />
          <Boxes matrices={furniture.benchBacks} color={BENCH_COLOR} />
          <Boxes matrices={furniture.bins} color={BIN_COLOR} />
        </>
      )}
      {boxes.signs.map((sign) => (
        <Plate key={sign.letter} {...sign} background={secondary} ink={primary} />
      ))}
    </group>
  )
}
