// The outer fence with its open gates and the turnstile banks (phase 33, steps 1 and 2; core/perimeter.ts). Four
// InstancedMeshes; it only reads the spec. Placed inside StreetLevel (a sunken stadium's street).

import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, type InstancedMesh } from 'three'
import { computeCapacity } from '../core/capacity'
import { perimeter, perimeterBoxes } from '../core/perimeter'
import { transport, transportBoxes } from '../core/transport'
import { useStadiumStore } from '../store/useStadiumStore'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
/** Colors (a look): galvanized steel fence, dark posts, steel turnstiles, a light canopy. */
const PANEL_COLOR = '#9aa1a6'
const POST_COLOR = '#4a4f54'
const CABINET_COLOR = '#c7cbcf'
const CANOPY_COLOR = '#e4e2dc'
/** The open gate leaves: painted steel, darker than the fence (a look). */
const GATE_COLOR = '#3d4a52'
/** Tinted bus windows, a light concrete mixed zone, dark asphalt for the bay (a look). */
const WINDOW_COLOR = '#1c2328'
const MIXED_COLOR = '#d6d2c8'
const BAY_COLOR = '#2b2e31'
/** White TV trucks, white stall lines, silver and dark VIP cars (a look). */
const TRUCK_COLOR = '#f2f2ef'
const LINE_COLOR = '#f4f4f0'
const CAR_COLOR = '#b9bdc2'
const DARK_CAR_COLOR = '#2f3439'
/** Shelter glass, the yellow stop marking, a white city bus, a blue metro sign (a look). */
const GLASS_COLOR = '#a9c4cf'
const STOP_COLOR = '#f2c81b'
const CITY_BUS_COLOR = '#e9e7e1'
const METRO_COLOR = '#1f5fbf'

function Boxes({ matrices, color, opacity = 1 }: { matrices: Float32Array; color: string; opacity?: number }) {
  const count = matrices.length / 16
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  if (count === 0) return null
  return (
    <instancedMesh key={count} ref={ref} args={[UNIT_BOX, undefined, count]}>
      <meshLambertMaterial color={color} transparent={opacity < 1} opacity={opacity} />
    </instancedMesh>
  )
}

export default function Perimeter() {
  const spec = useStadiumStore((state) => state.spec)
  const busColor = spec.meta.colors.primary
  // The whole spec: perimeter() keeps its result per spec object, so the feasibility panel, which asks
  // for the same one, does not compute it again.
  const boxes = useMemo(() => (spec.operation ? perimeterBoxes(perimeter(spec, computeCapacity(spec))) : null), [spec])
  const moving = useMemo(() => (spec.operation?.transport ? transportBoxes(transport(spec)) : null), [spec])
  if (!boxes) return null
  return (
    <group>
      {/* The fence is a mesh: a little see-through from afar (a look). */}
      <Boxes matrices={boxes.panels} color={PANEL_COLOR} opacity={0.75} />
      <Boxes matrices={boxes.leaves} color={GATE_COLOR} />
      <Boxes matrices={boxes.posts} color={POST_COLOR} />
      <Boxes matrices={boxes.cabinets} color={CABINET_COLOR} />
      <Boxes matrices={boxes.canopies} color={CANOPY_COLOR} />
      {/* Step 3: the team buses in the club color, the mixed zone and the bay. */}
      <Boxes matrices={boxes.buses} color={busColor} />
      <Boxes matrices={boxes.windows} color={WINDOW_COLOR} />
      <Boxes matrices={boxes.mixed} color={MIXED_COLOR} />
      <Boxes matrices={boxes.bay} color={BAY_COLOR} />
      {/* Step 4: the TV compound and the VIP parking. */}
      <Boxes matrices={boxes.trucks} color={TRUCK_COLOR} />
      <Boxes matrices={boxes.dishes} color={CANOPY_COLOR} />
      <Boxes matrices={boxes.lowFence} color={PANEL_COLOR} />
      <Boxes matrices={boxes.lines} color={LINE_COLOR} />
      <Boxes matrices={boxes.cars} color={CAR_COLOR} />
      <Boxes matrices={boxes.darkCars} color={DARK_CAR_COLOR} />
      {/* Step 5: the bus stop and the metro entrance. */}
      {moving && (
        <>
          <Boxes matrices={moving.glass} color={GLASS_COLOR} opacity={0.45} />
          <Boxes matrices={moving.concrete} color={MIXED_COLOR} />
          <Boxes matrices={moving.dark} color={POST_COLOR} />
          <Boxes matrices={moving.marks} color={STOP_COLOR} />
          <Boxes matrices={moving.bus} color={CITY_BUS_COLOR} />
          <Boxes matrices={moving.sign} color={METRO_COLOR} />
        </>
      )}
    </group>
  )
}
