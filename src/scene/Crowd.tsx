// The crowd of one stand in photo mode (phase 22, step 3): a fan on part of the seats
// (core/crowd.ts). InstancedMeshes per stand: bodies (shirt colors), heads (skin tones) and, since
// phase 37, one per hair style (short, long, cap; bald has none), every fan with its own size; drawn
// only in photo mode, so editing never pays for it. Phase 37, step 4: the fans near the camera also get
// arms, a neck, a nose and eyes (four more InstancedMeshes), chosen again each time the camera stops.

import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Group, InstancedBufferAttribute, type InstancedMesh, Vector3 } from 'three'
import { useFrame } from '@react-three/fiber'
import {
  buildFanBody,
  buildFanDetail,
  buildFanHead,
  buildHair,
  type CrowdLevel,
  crowdOnSeats,
  crowdWithoutSeat,
  detailGroup,
  type FanDetailPart,
  fansNear,
  hairGroup,
  type HairStyle,
} from '../core/crowd'
import { MATRIX_SIZE, type SeatGroup } from '../core/seatLayout'
import { toBufferGeometry } from './toBufferGeometry'

const BODY = toBufferGeometry(buildFanBody())
const HEAD = toBufferGeometry(buildFanHead())
const DETAIL: [FanDetailPart, typeof BODY][] = (['sleeves', 'hands', 'neck', 'eyes'] as const).map((part) => [part, toBufferGeometry(buildFanDetail(part))])
/** Dark eyes (a look). */
const EYE_COLOR = '#1d1a18'
/** The camera counts as stopped after this many still frames, and as moved past this distance (a look). */
const STILL_FRAMES = 12
const MOVED = 0.5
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

function Fans({ matrices, colors, geometry }: { matrices: Float32Array; colors: Float32Array | null; geometry: typeof BODY }) {
  const ref = useRef<InstancedMesh>(null)
  const count = matrices.length / MATRIX_SIZE
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor = colors ? new InstancedBufferAttribute(colors, 3) : null
    mesh.computeBoundingSphere()
  }, [matrices, colors])
  return (
    // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
    // receiveOnly: fans get the shadow of the roof but cast none (PhotoShadows).
    <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]} userData={{ receiveOnly: true }}>
      <meshLambertMaterial color={colors ? '#ffffff' : EYE_COLOR} />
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
  // The fans near the camera (step 4): the camera in the frame of this stand, checked when it stops.
  const group = useRef<Group>(null)
  const [near, setNear] = useState<number[]>([])
  const state = useRef({ last: new Vector3(Infinity, 0, 0), chosenAt: new Vector3(Infinity, 0, 0), still: 0, crowd: shown })
  useFrame(({ camera }) => {
    const s = state.current
    const moved = camera.position.distanceToSquared(s.last) > 1e-6
    s.last.copy(camera.position)
    s.still = moved ? 0 : s.still + 1
    const changed = s.crowd !== shown
    if (!group.current || (s.still !== STILL_FRAMES && !changed)) return
    if (!changed && camera.position.distanceTo(s.chosenAt) < MOVED) return
    s.crowd = shown
    s.chosenAt.copy(camera.position)
    const local = group.current.worldToLocal(camera.position.clone())
    const picked = fansNear(shown, [local.x, local.y, local.z])
    setNear((before) => (before.length === 0 && picked.length === 0 ? before : picked))
  })
  const detail = useMemo(() => DETAIL.map(([part, geometry]) => ({ part, geometry, ...detailGroup(shown, near, part) })), [shown, near])
  if (shown.matrices.length === 0) return null
  return (
    <group ref={group}>
      <Fans matrices={shown.bodies} colors={shown.shirts} geometry={BODY} />
      <Fans matrices={shown.heads} colors={shown.skins} geometry={HEAD} />
      {hair.map((h) => h.matrices.length > 0 && <Fans key={h.style} matrices={h.matrices} colors={h.colors} geometry={h.geometry} />)}
      {detail.map((d) => d.matrices.length > 0 && <Fans key={d.part} matrices={d.matrices} colors={d.colors} geometry={d.geometry} />)}
    </group>
  )
}

export default memo(Crowd)
