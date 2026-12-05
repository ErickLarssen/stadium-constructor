// One section (straight side or corner) of one tier: the concrete steps, the front
// wall (club secondary color), the back wall (club primary color) and the seats.
// It only draws: the shapes and seat positions come from src/core.
// Geometry is recomputed only when this tier or the field changes (useMemo),
// and old geometry is freed with dispose().

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, type BufferGeometry, type InstancedMesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MATRIX_SIZE, sectionSeatMatrices } from '../core/seatLayout'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionSeating } from '../core/seating'
import type { SectionPlacement, StadiumSpec, Tier } from '../core/spec'
import { buildSectionStandParts, sectionTransform } from '../core/standGeometry'
import { toBufferGeometry } from './toBufferGeometry'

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
  /** A RESOLVED tier (absolute setback and baseHeight; see core/tierLayout.ts). */
  tier: Tier
  placement: SectionPlacement
  field: StadiumSpec['field']
  /** Stadium shape (and oval offsets): decides the plan of the section seen from above. */
  layout: PlanLayout
  /** Sector type and tribune of this section (decide the seat widths). */
  seating: SectionSeating
  /** Seat color of this section (its own color, or the club seat color). */
  seatColor: string
  /** Club primary color: the outside (back) wall. */
  primaryColor: string
  /** Club secondary color: the front wall facing the field. */
  secondaryColor: string
}

function Stand({ tier, placement, field, layout, seating, seatColor, primaryColor, secondaryColor }: StandProps) {
  const transform = useMemo(() => sectionTransform(placement, field), [placement, field])

  // Steps and walls: number arrays from core -> three.js geometries.
  // Colors are not dependencies: changing a color only repaints, it does not rebuild.
  const parts = useMemo(() => {
    const data = buildSectionStandParts(placement, tier, field, layout)
    return {
      steps: toBufferGeometry(data.steps),
      frontWall: toBufferGeometry(data.frontWall),
      backWall: toBufferGeometry(data.backWall),
    }
  }, [placement, tier, field, layout])
  // Free the old geometries from GPU memory when they are replaced or removed.
  useEffect(
    () => () => {
      parts.steps.dispose()
      parts.frontWall.dispose()
      parts.backWall.dispose()
    },
    [parts],
  )

  // Seats: one matrix per seat, all drawn in a single InstancedMesh.
  // Only the numbers of the seating are dependencies (the object is new on every spec change).
  const seatingType = seating.seating
  const tribuneWidth = seating.tribune?.width
  const matrices = useMemo(
    () =>
      sectionSeatMatrices(placement, tier, field, layout, {
        seating: seatingType,
        tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
      }),
    [placement, tier, field, layout, seatingType, tribuneWidth],
  )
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
      <mesh geometry={parts.steps}>
        <meshLambertMaterial color={CONCRETE_COLOR} />
      </mesh>
      <mesh geometry={parts.frontWall}>
        <meshLambertMaterial color={secondaryColor} />
      </mesh>
      <mesh geometry={parts.backWall}>
        <meshLambertMaterial color={primaryColor} />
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
