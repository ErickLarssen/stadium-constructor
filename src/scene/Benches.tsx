// Substitutes' benches (core/benchGeometry.ts says what): seats, floors, steel ribs and the
// dashes of the technical areas as InstancedMeshes, and the acrylic cover as one mesh.
// Recomputed only when the stadium changes.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, DoubleSide, type InstancedMesh } from 'three'
import { buildBenchParts } from '../core/benchGeometry'
import { buildSeatModel } from '../core/seatModels'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
/** The two bench seat models: "concha" is the tall plastic seat, "poltrona" the armchair. */
const SEAT_GEOMETRIES = { shell: toBufferGeometry(buildSeatModel('highBack')), armchair: toBufferGeometry(buildSeatModel('armchair')) }
const CONCRETE = '#a19f99'
const STEEL = '#8b9198'
const ACRYLIC = '#d6ecf7'

function Instances({ matrices, geometry, color }: { matrices: Float32Array; geometry: typeof UNIT_BOX | (typeof SEAT_GEOMETRIES)['shell']; color: string }) {
  const ref = useRef<InstancedMesh>(null)
  const count = matrices.length / 16
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  if (count === 0) return null
  return (
    <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]}>
      <meshLambertMaterial color={color} />
    </instancedMesh>
  )
}

export default function Benches() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const benches = useStadiumStore((state) => state.spec.benches)
  const primary = useStadiumStore((state) => state.spec.meta.colors.primary)

  const parts = useMemo(() => buildBenchParts({ tiers, field, layout, benches }), [tiers, field, layout, benches])
  const canopy = useMemo(() => (parts.canopy.positions.length > 0 ? toBufferGeometry(parts.canopy) : null), [parts])
  useEffect(() => () => canopy?.dispose(), [canopy])

  if (!benches) return null
  return (
    <group>
      <Instances matrices={parts.seats} geometry={SEAT_GEOMETRIES[benches.seatModel]} color={benches.color ?? primary} />
      <Instances matrices={parts.floors} geometry={UNIT_BOX} color={CONCRETE} />
      <Instances matrices={parts.ribs} geometry={UNIT_BOX} color={STEEL} />
      <Instances matrices={parts.dashes} geometry={UNIT_BOX} color="#ffffff" />
      {canopy && (
        <mesh geometry={canopy} renderOrder={1}>
          <meshLambertMaterial color={ACRYLIC} transparent opacity={0.3} depthWrite={false} side={DoubleSide} />
        </mesh>
      )}
    </group>
  )
}
