// One section (straight side or corner) of one tier: the concrete steps, the front
// wall (club secondary color), the back wall (club primary color) and the seats.
// It only draws: the shapes and seat positions come from src/core.
// Geometry is recomputed only when this tier or the field changes (useMemo),
// and old geometry is freed with dispose().

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { BufferGeometry, InstancedMesh } from 'three'
import { MATRIX_SIZE, sectionSeatGroups } from '../core/seatLayout'
import { buildSeatModel, SEAT_MODELS } from '../core/seatModels'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionSeating } from '../core/seating'
import type { SeatModel, SectionPlacement, StadiumSpec, Tier } from '../core/spec'
import { buildSectionStandParts, sectionTransform } from '../core/standGeometry'
import { toBufferGeometry } from './toBufferGeometry'

/**
 * The seat models (core/seatModels.ts), made once and shared by every seat of every stand.
 * They are never disposed: they live as long as the page.
 */
const SEAT_GEOMETRIES = Object.fromEntries(
  SEAT_MODELS.map((model) => [model, toBufferGeometry(buildSeatModel(model))]),
) as Record<SeatModel, BufferGeometry>

/** The seats of one model: one InstancedMesh (one draw call for all of them). */
function SeatInstances({ model, matrices, color }: { model: SeatModel; matrices: Float32Array; color: string }) {
  const seatCount = matrices.length / MATRIX_SIZE
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    // Lets three.js skip these seats when they are off-screen.
    mesh.computeBoundingSphere()
  }, [matrices])
  return (
    // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
    <instancedMesh key={seatCount} ref={ref} args={[SEAT_GEOMETRIES[model], undefined, seatCount]}>
      <meshLambertMaterial color={color} />
    </instancedMesh>
  )
}
const CONCRETE_COLOR = '#a19d94'

interface StandProps {
  /** A RESOLVED tier (absolute setback and baseHeight; see core/tierLayout.ts). */
  tier: Tier
  placement: SectionPlacement
  field: StadiumSpec['field']
  /** Stadium shape (and oval offsets): decides the plan of the section seen from above. */
  layout: PlanLayout
  /** Sector type, seat model and tribune of this section (decide the seat widths and models). */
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
  // One group (InstancedMesh) per seat model in this section.
  const seatingType = seating.seating
  const seatModel = seating.seatModel
  const tribuneWidth = seating.tribune?.width
  const seatGroups = useMemo(
    () =>
      sectionSeatGroups(placement, tier, field, layout, {
        seating: seatingType,
        seatModel,
        tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
      }),
    [placement, tier, field, layout, seatingType, seatModel, tribuneWidth],
  )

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
      {seatGroups.map((group) => (
        <SeatInstances key={group.model} model={group.model} matrices={group.matrices} color={seatColor} />
      ))}
    </group>
  )
}

// memo: a stand is only redrawn when its own props change.
export default memo(Stand)
