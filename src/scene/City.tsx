// The city around the stadium (phase 34), from core/city.ts: streets with their center lines and
// the blocks with their sidewalks, the buildings on their lots (with the windows of the distant
// buildings, lit at night), the squares and the trees. Every kind of piece is one InstancedMesh
// (one draw call each, inside the city's fps budget, CITY_BUDGET). It only draws.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { MeshLambertMaterial } from 'three'
import { buildCity, type CityBlock } from '../core/city'
import type { LandscapePiece } from '../core/landscape'
import type { Mark, Rect } from '../core/surroundingElements'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { createBuildingMaterial, setBuildingNight } from './buildingMaterial'
import { Pieces } from './InstancedPieces'
import { BOX, FLAT_SQUARE, PLAIN } from './instancedShapes'
import { nightAmount } from './nightAmount'
import Trees from './Trees'

// The same layers as the surroundings (SurroundingElements.tsx): asphalt at 0, marks 2 cm above.
const ASPHALT_Y = 0
const MARK_Y = 0.02
/** Height of the sidewalk curb (a look). */
const CURB_HEIGHT = 0.15

const ROAD_COLOR = '#3b3c3f'
const MARK_COLOR = '#eeeeea'
const SIDEWALK_COLOR = '#b3aea4'
/** The inside of a block, around and behind the buildings: yards and gardens. */
const LOT_COLOR = '#7d8166'
/** The lawn of a square (a look). */
const LAWN_COLOR = '#5f8a3e'
/** The paths of a square stand a little above its lawn. */
const PATH_LIFT = 0.02

const flat = (r: Rect, y: number, color: string): LandscapePiece => ({
  x: (r.x0 + r.x1) / 2,
  y,
  z: (r.z0 + r.z1) / 2,
  width: r.x1 - r.x0,
  height: 1,
  depth: r.z1 - r.z0,
  angle: 0,
  color,
})
const markPiece = (m: Mark) => flat({ x0: m.x - m.along / 2, x1: m.x + m.along / 2, z0: m.z - m.across / 2, z1: m.z + m.across / 2 }, MARK_Y, MARK_COLOR)
const inside = (b: CityBlock): Rect => ({ x0: b.x0 + b.walk.x0, x1: b.x1 - b.walk.x1, z0: b.z0 + b.walk.z0, z1: b.z1 - b.walk.z1 })

export default function City() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const surroundings = useStadiumStore((state) => state.spec.surroundings)
  const facade = useStadiumStore((state) => state.spec.facade)
  const site = useStadiumStore((state) => state.spec.site)
  const exits = useStadiumStore((state) => state.spec.exits)
  const towers = useStadiumStore((state) => state.spec.towers)
  const operation = useStadiumStore((state) => state.spec.operation)
  // The low graphics quality leaves out the small trees and what stands on the roofs (step 4).
  const low = useViewStore((state) => state.quality === 'low')
  const city = useMemo(
    () => buildCity({ tiers, field, layout, roof, surroundings, facade, site, exits, towers, operation }),
    [tiers, field, layout, roof, surroundings, facade, site, exits, towers, operation],
  )
  // The windows of the distant buildings (Landscape.tsx), with their own night setting.
  const buildings = useMemo(() => createBuildingMaterial(), [])
  useEffect(() => () => buildings.dispose(), [buildings])
  const buildingsRef = useRef<MeshLambertMaterial | null>(null)
  useEffect(() => {
    buildingsRef.current = buildings
  }, [buildings])
  useFrame(() => {
    if (buildingsRef.current) setBuildingNight(buildingsRef.current, nightAmount.current)
  })
  const pieces = useMemo(() => {
    if (!city) return null
    return {
      roads: city.roads.map((r) => flat(r, ASPHALT_Y, ROAD_COLOR)),
      marks: city.marks.map(markPiece),
      // The whole block as a slab at curb height (its edge is the sidewalk), the inside on top.
      walks: city.blocks.map((b) => ({ ...flat(b, 0, SIDEWALK_COLOR), height: CURB_HEIGHT })),
      lots: city.blocks.map((b) => flat(inside(b), CURB_HEIGHT + 0.01, city.squares.some((s) => s.cell[0] === b.cell[0] && s.cell[1] === b.cell[1]) ? LAWN_COLOR : LOT_COLOR)),
      paths: city.squares.flatMap((s) => s.paths.map((p) => ({ ...p, y: CURB_HEIGHT + 0.01 + PATH_LIFT }))),
      benches: city.squares.flatMap((s) => s.benches.map((p) => ({ ...p, y: p.y + CURB_HEIGHT }))),
      // The buildings stand on the block (curb height).
      bodies: city.lots.flatMap((l) => l.bodies.map((p) => ({ ...p, y: p.y + CURB_HEIGHT }))),
      roofs: low ? [] : city.lots.flatMap((l) => l.roofs.map((p) => ({ ...p, y: p.y + CURB_HEIGHT }))),
    }
  }, [city, low])
  const trees = useMemo(() => (city ? (low ? city.trees : [...city.trees, ...city.minorTrees]) : []), [city, low])
  if (!pieces || !city) return null
  return (
    <group name="city">
      <Pieces pieces={pieces.roads} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={pieces.marks} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={pieces.walks} geometry={BOX} material={PLAIN} />
      <Pieces pieces={pieces.lots} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={pieces.bodies} geometry={BOX} material={buildings} />
      <Pieces pieces={pieces.roofs} geometry={BOX} material={PLAIN} />
      <Pieces pieces={pieces.paths} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={pieces.benches} geometry={BOX} material={PLAIN} />
      <Trees trees={trees} base={CURB_HEIGHT} />
    </group>
  )
}
