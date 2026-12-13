// The elements around the stadium (phase 20, step 3): the plaza, the streets, the parking lots
// with their cars, and the trees, from core/surroundingElements.ts. Repeated things (marks, cars,
// trees, road and lot surfaces) are InstancedMeshes. It only draws.

import { useEffect, useMemo } from 'react'
import { Path, Shape, ShapeGeometry } from 'three'
import { pitHoles } from '../core/benchGeometry'
import type { LandscapePiece } from '../core/landscape'
import { buildSurroundingElements, type Car, type Mark, type Rect } from '../core/surroundingElements'
import { GROUND_TILE } from '../core/surroundings'
import { streetHole } from '../core/sunkenSite'
import { type PlanPoint, rectPoints } from './polygonPlane'
import { useStadiumStore } from '../store/useStadiumStore'
import { groundTexture, groundTint } from './groundTexture'
import { Pieces } from './InstancedPieces'
import { BOX, FLAT_SQUARE, PLAIN, ROUND_CROWN, TRUNK } from './instancedShapes'

// Flat layers a couple of centimeters apart (the ground is at -0.05, the runoff strip at 0).
const PLAZA_Y = -0.03
const ASPHALT_Y = 0
const MARK_Y = 0.02

const PLAZA_COLOR = '#b9b2a5'
const ROAD_COLOR = '#3b3c3f'
const LOT_COLOR = '#4a4b4f'
const MARK_COLOR = '#eeeeea'
/** The cabin of every car: dark, like its windows. */
const CABIN_COLOR = '#2a3037'

const flat = (x0: number, x1: number, z0: number, z1: number, y: number, color: string): LandscapePiece => ({
  x: (x0 + x1) / 2,
  y,
  z: (z0 + z1) / 2,
  width: x1 - x0,
  height: 1,
  depth: z1 - z0,
  angle: 0,
  color,
})
const rectPiece = (r: Rect, y: number, color: string) => flat(r.x0, r.x1, r.z0, r.z1, y, color)
const markPiece = (m: Mark) => flat(m.x - m.along / 2, m.x + m.along / 2, m.z - m.across / 2, m.z + m.across / 2, MARK_Y, MARK_COLOR)

/** A car: body (with its color) and a cabin on top, set back a little. Length along z. */
function carPieces(cars: readonly Car[]): { bodies: LandscapePiece[]; cabins: LandscapePiece[] } {
  const bodies = cars.map((c) => ({ x: c.x, y: 0.2, z: c.z, width: 1.8, height: 0.75, depth: 4.4, angle: c.angle, color: c.color }))
  const cabins = cars.map((c) => ({ x: c.x, y: 0.95, z: c.z - 0.2, width: 1.6, height: 0.6, depth: 2.3, angle: c.angle, color: CABIN_COLOR }))
  return { bodies, cabins }
}

/** The plaza: a rounded rectangle, holed where the sunken benches' pits are. UVs in meters. */
function plazaGeometry(halfLength: number, halfWidth: number, corner: number, holes: readonly (readonly PlanPoint[])[]): ShapeGeometry {
  // Built in the plane's own frame (x, y); lying flat, world z = -y.
  const shape = new Shape()
  const [hx, hy, r] = [halfLength, halfWidth, corner]
  shape.moveTo(-hx + r, -hy)
  shape.lineTo(hx - r, -hy)
  shape.absarc(hx - r, -hy + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(hx, hy - r)
  shape.absarc(hx - r, hy - r, r, 0, Math.PI / 2, false)
  shape.lineTo(-hx + r, hy)
  shape.absarc(-hx + r, hy - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(-hx, -hy + r)
  shape.absarc(-hx + r, -hy + r, r, Math.PI, (3 * Math.PI) / 2, false)
  for (const hole of holes) {
    const path = new Path()
    path.moveTo(hole[0][0], -hole[0][1])
    for (const [x, z] of hole.slice(1)) path.lineTo(x, -z)
    path.closePath()
    shape.holes.push(path)
  }
  return new ShapeGeometry(shape, 8)
}

export default function SurroundingElements() {
  const facade = useStadiumStore((state) => state.spec.facade)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const surroundings = useStadiumStore((state) => state.spec.surroundings)
  const site = useStadiumStore((state) => state.spec.site)
  const benches = useStadiumStore((state) => state.spec.benches)
  // Rebuilt only when the stadium's outline or the surroundings change.
  const elements = useMemo(() => buildSurroundingElements({ facade, tiers, field, layout, roof, surroundings, site }), [facade, tiers, field, layout, roof, surroundings, site])
  // A sunken stadium (phase 32): the plaza is at street level, open where the stadium (or the lake) is.
  const holes = useMemo(() => {
    const hole = streetHole({ tiers, field, layout, roof, facade, site })
    if (hole) return [hole]
    return pitHoles({ tiers, field, layout, benches }).map((h) => rectPoints(h.xMin, h.xMax, Math.min(h.zNear, h.zFar), Math.max(h.zNear, h.zFar)))
  }, [tiers, field, layout, roof, facade, benches, site])
  const plaza = useMemo(
    () => (elements.plaza ? plazaGeometry(elements.plaza.halfLength, elements.plaza.halfWidth, elements.plaza.corner, holes) : null),
    [elements.plaza, holes],
  )
  useEffect(() => () => plaza?.dispose(), [plaza])
  // The plaza's UVs are in meters: one tile every GROUND_TILE meters.
  const paving = useMemo(() => groundTexture('pavement', 1 / GROUND_TILE), [])
  useEffect(() => () => paving?.dispose(), [paving])
  const pavingTint = useMemo(() => groundTint(PLAZA_COLOR, true), [])

  const surfaces = useMemo(
    () => [...elements.roads.map((r) => rectPiece(r, ASPHALT_Y, ROAD_COLOR)), ...elements.lots.map((r) => rectPiece(r, ASPHALT_Y, LOT_COLOR))],
    [elements],
  )
  const marks = useMemo(() => [...elements.roadMarks, ...elements.stallLines].map(markPiece), [elements])
  const cars = useMemo(() => carPieces(elements.cars), [elements])

  if (!surroundings) return null
  return (
    <group>
      {plaza && (
        <mesh geometry={plaza} position={[0, PLAZA_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshLambertMaterial color={pavingTint} map={paving} />
        </mesh>
      )}
      <Pieces pieces={surfaces} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={marks} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={cars.bodies} geometry={BOX} material={PLAIN} />
      <Pieces pieces={cars.cabins} geometry={BOX} material={PLAIN} />
      <Pieces pieces={elements.trunks} geometry={TRUNK} material={PLAIN} />
      <Pieces pieces={elements.crowns} geometry={ROUND_CROWN} material={PLAIN} />
    </group>
  )
}
