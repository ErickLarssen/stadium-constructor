// The vehicles around the stadium (phase 37, step 2; core/vehicles.ts): the team buses, the TV trucks,
// the VIP cars, the city bus at the stop and the cars in the lots. One InstancedMesh per kind and part
// (body, glass, tyres, hubcaps, lights, taillights, trim): 7 per kind, whatever the number of vehicles.
// The body takes the color of each vehicle. At night the buses (engines running) light their headlights,
// destination sign and taillights; the parked cars and trucks stay dark. It only reads the spec.
// Placed inside StreetLevel, like the lots and the perimeter.

import { useLayoutEffect, useMemo, useRef } from 'react'
import { type BufferGeometry, Color, type InstancedMesh, type MeshLambertMaterial } from 'three'
import { useFrame } from '@react-three/fiber'
import { computeCapacity } from '../core/capacity'
import { buildVehicle, VEHICLE_PARTS, vehicleMatrix, vehiclePlacements, type VehicleKind, type VehiclePart, type VehiclePlacement } from '../core/vehicles'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'
import { useStadiumStore } from '../store/useStadiumStore'
import SurfaceMaterial from './SurfaceMaterial'
import type { SurfaceKind } from '../core/materials'

/** Tinted glass, black tyres, silver hubcaps, warm white headlights, red taillights, dark trim (a look). */
const PART_COLOR: Record<Exclude<VehiclePart, 'body'>, string> = {
  glass: '#1d2a33',
  tyre: '#1a1b1d',
  hubcap: '#c3c7cb',
  light: '#eeeadc',
  tail: '#a3201c',
  trim: '#2a2d30',
}
/** How bright the lit parts of a running bus get at night (a look). */
const GLOW: Partial<Record<VehiclePart, { color: string; strength: number }>> = {
  light: { color: '#fff1cf', strength: 1.5 },
  tail: { color: '#ff2a1a', strength: 0.9 },
}
const RUNNING: ReadonlySet<VehicleKind> = new Set(['teamBus', 'cityBus'])

/** The geometry of every kind and part, built once (shared by all the vehicles, never disposed). */
const geometries = new Map<VehicleKind, Record<VehiclePart, BufferGeometry>>()
function geometryOf(kind: VehicleKind, part: VehiclePart): BufferGeometry {
  let parts = geometries.get(kind)
  if (!parts) {
    const model = buildVehicle(kind)
    parts = Object.fromEntries(VEHICLE_PARTS.map((p) => [p, toBufferGeometry(model[p])])) as Record<VehiclePart, BufferGeometry>
    geometries.set(kind, parts)
  }
  return parts[part]
}

/** What each part is made of in photo mode (core/materials.ts). Lights are covered by glass. */
const PART_SURFACE: Record<VehiclePart, SurfaceKind> = {
  body: 'carPaint',
  glass: 'glass',
  tyre: 'tyre',
  hubcap: 'steel',
  light: 'glass',
  tail: 'glass',
  trim: 'seatPlastic',
}

function Part({ kind, part, list }: { kind: VehicleKind; part: VehiclePart; list: readonly VehiclePlacement[] }) {
  const ref = useRef<InstancedMesh>(null)
  const material = useRef<MeshLambertMaterial>(null)
  const glow = RUNNING.has(kind) ? GLOW[part] : undefined
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const color = new Color()
    list.forEach((v, k) => {
      mesh.instanceMatrix.array.set(vehicleMatrix(v), k * 16)
      if (part === 'body') mesh.setColorAt(k, color.set(v.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [list, part])
  useFrame(() => {
    if (glow && material.current) material.current.emissiveIntensity = nightAmount.current * glow.strength
  })
  return (
    <instancedMesh key={list.length} ref={ref} args={[geometryOf(kind, part), undefined, list.length]}>
      <SurfaceMaterial
        ref={material}
        surface={PART_SURFACE[part]}
        color={part === 'body' ? '#ffffff' : PART_COLOR[part]}
        emissive={glow?.color ?? '#000000'}
        emissiveIntensity={0}
      />
    </instancedMesh>
  )
}

export default function Vehicles() {
  const spec = useStadiumStore((state) => state.spec)
  const byKind = useMemo(() => {
    const out = new Map<VehicleKind, VehiclePlacement[]>()
    for (const v of vehiclePlacements(spec, computeCapacity(spec))) out.set(v.kind, [...(out.get(v.kind) ?? []), v])
    return [...out]
  }, [spec])
  return (
    <group>
      {byKind.map(([kind, list]) => VEHICLE_PARTS.map((part) => <Part key={`${kind}-${part}`} kind={kind} part={part} list={list} />))}
    </group>
  )
}
