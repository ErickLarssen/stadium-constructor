// The crowd of one stand in photo mode (phase 22, step 3): a fan on part of the seats
// (core/crowd.ts). Two InstancedMesh per stand, bodies (shirt colors) and heads (skin tones),
// sharing the seat matrices; drawn only in photo mode, so editing never pays for it.

import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedBufferAttribute, type InstancedMesh } from 'three'
import { buildFanBody, buildFanHead, type CrowdLevel, crowdOnSeats, crowdWithoutSeat } from '../core/crowd'
import { MATRIX_SIZE, type SeatGroup } from '../core/seatLayout'
import { toBufferGeometry } from './toBufferGeometry'

const BODY = toBufferGeometry(buildFanBody())
const HEAD = toBufferGeometry(buildFanHead())

interface CrowdProps {
  groups: readonly SeatGroup[]
  level: CrowdLevel
  seed: string
  primary: string
  secondary: string
  /** "Câmera sentada" (phase 24): the seat the camera sits on has no fan (local frame of the stand). */
  hiddenSeat?: [number, number, number]
}

function Fans({ matrices, colors, geometry }: { matrices: Float32Array; colors: Float32Array; geometry: typeof BODY }) {
  const ref = useRef<InstancedMesh>(null)
  const count = matrices.length / MATRIX_SIZE
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor = new InstancedBufferAttribute(colors, 3)
    mesh.computeBoundingSphere()
  }, [matrices, colors])
  return (
    // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
    // receiveOnly: fans get the shadow of the roof but cast none (PhotoShadows).
    <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]} userData={{ receiveOnly: true }}>
      <meshLambertMaterial color="#ffffff" />
    </instancedMesh>
  )
}

function Crowd({ groups, level, seed, primary, secondary, hiddenSeat }: CrowdProps) {
  const crowd = useMemo(() => {
    // Every seat of the stand together (all seat models), then the fans on them.
    const total = groups.reduce((sum, g) => sum + g.matrices.length, 0)
    const seats = new Float32Array(total)
    let offset = 0
    for (const group of groups) {
      seats.set(group.matrices, offset)
      offset += group.matrices.length
    }
    return crowdOnSeats(seats, level, seed, { primary, secondary })
  }, [groups, level, seed, primary, secondary])
  const shown = useMemo(() => (hiddenSeat ? crowdWithoutSeat(crowd, hiddenSeat) : crowd), [crowd, hiddenSeat])
  if (shown.matrices.length === 0) return null
  return (
    <>
      <Fans matrices={shown.matrices} colors={shown.shirts} geometry={BODY} />
      <Fans matrices={shown.matrices} colors={shown.skins} geometry={HEAD} />
    </>
  )
}

export default memo(Crowd)
