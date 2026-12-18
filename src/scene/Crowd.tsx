// The crowd of one stand in photo mode (phase 22, step 3): a fan on part of the seats
// (core/crowd.ts). InstancedMeshes per stand: bodies (shirt colors), heads (skin tones) and, since
// phase 37, one per hair style (short, long, cap; bald has none), every fan with its own size; drawn
// only in photo mode, so editing never pays for it.

import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedBufferAttribute, type InstancedMesh } from 'three'
import { buildFanBody, buildFanHead, buildHair, type CrowdLevel, crowdOnSeats, crowdWithoutSeat, hairGroup, type HairStyle } from '../core/crowd'
import { MATRIX_SIZE, type SeatGroup } from '../core/seatLayout'
import { toBufferGeometry } from './toBufferGeometry'

const BODY = toBufferGeometry(buildFanBody())
const HEAD = toBufferGeometry(buildFanHead())
const HAIR: [HairStyle, typeof BODY][] = (['short', 'long', 'cap'] as const).map((style) => [style, toBufferGeometry(buildHair(style))])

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
  const hair = useMemo(() => HAIR.map(([style, geometry]) => ({ style, geometry, ...hairGroup(shown, style) })), [shown])
  if (shown.matrices.length === 0) return null
  return (
    <>
      <Fans matrices={shown.bodies} colors={shown.shirts} geometry={BODY} />
      <Fans matrices={shown.heads} colors={shown.skins} geometry={HEAD} />
      {hair.map((h) => h.matrices.length > 0 && <Fans key={h.style} matrices={h.matrices} colors={h.colors} geometry={h.geometry} />)}
    </>
  )
}

export default memo(Crowd)
