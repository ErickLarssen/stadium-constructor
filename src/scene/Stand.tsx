// One straight side of one tier: the concrete steps + the seats.
// It only draws: the shapes and seat positions come from src/core.
// Geometry is recomputed only when this tier or the field changes (useMemo),
// and old geometry is freed with dispose().

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, type InstancedMesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sideLength } from '../core/capacity'
import { MATRIX_SIZE, sideSeatMatrices } from '../core/seatLayout'
import type { Side, StadiumSpec, Tier } from '../core/spec'
import { buildSideStandGeometry, sideTransform } from '../core/standGeometry'

/**
 * The seat model, made by code and shared by every seat of every stand:
 * a block (seat + base) and a backrest. The seat faces the field (local -Z),
 * so the backrest is on the +Z side. 24 triangles per seat.
 */
function createSeatGeometry(): BufferGeometry {
  const seat = new BoxGeometry(0.44, 0.42, 0.4).translate(0, 0.21, 0)
  const backrest = new BoxGeometry(0.44, 0.35, 0.06).translate(0, 0.42 + 0.175, 0.17)
  const merged = mergeGeometries([seat, backrest])
  seat.dispose()
  backrest.dispose()
  return merged
}

const SEAT_GEOMETRY = createSeatGeometry()
const CONCRETE_COLOR = '#a19d94'

interface StandProps {
  tier: Tier
  side: Side
  field: StadiumSpec['field']
  seatColor: string
}

function Stand({ tier, side, field, seatColor }: StandProps) {
  const length = sideLength(side, field)
  const transform = useMemo(() => sideTransform(side, field), [side, field])

  // Concrete: number arrays from core -> three.js BufferGeometry.
  const concrete = useMemo(() => {
    const data = buildSideStandGeometry(tier, length)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(data.positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(data.normals, 3))
    geometry.computeBoundingSphere()
    return geometry
  }, [tier, length])
  // Free the old geometry from GPU memory when it is replaced or removed.
  useEffect(() => () => concrete.dispose(), [concrete])

  // Seats: one matrix per seat, all drawn in a single InstancedMesh.
  const matrices = useMemo(() => sideSeatMatrices(tier, length), [tier, length])
  const seatCount = matrices.length / MATRIX_SIZE
  const seatsRef = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = seatsRef.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    // Lets three.js skip the whole stand when it is off-screen.
    mesh.computeBoundingSphere()
  }, [matrices])

  return (
    <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
      <mesh geometry={concrete}>
        <meshLambertMaterial color={CONCRETE_COLOR} />
      </mesh>
      {seatCount > 0 && (
        // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
        <instancedMesh key={seatCount} ref={seatsRef} args={[SEAT_GEOMETRY, undefined, seatCount]}>
          <meshLambertMaterial color={seatColor} />
        </instancedMesh>
      )}
    </group>
  )
}

// memo: a stand is only redrawn when its own props change.
export default memo(Stand)
