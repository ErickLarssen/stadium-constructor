// The city around the stadium (phase 34), from core/city.ts: streets with their center lines and
// the blocks with their sidewalks. Every kind of piece is one InstancedMesh (one draw call each,
// inside the city's fps budget, CITY_BUDGET). It only draws.

import { useMemo } from 'react'
import { buildCity, type CityBlock } from '../core/city'
import type { LandscapePiece } from '../core/landscape'
import type { Mark, Rect } from '../core/surroundingElements'
import { useStadiumStore } from '../store/useStadiumStore'
import { Pieces } from './InstancedPieces'
import { BOX, FLAT_SQUARE, PLAIN } from './instancedShapes'

// The same layers as the surroundings (SurroundingElements.tsx): asphalt at 0, marks 2 cm above.
const ASPHALT_Y = 0
const MARK_Y = 0.02
/** Height of the sidewalk curb (a look). */
const CURB_HEIGHT = 0.15

const ROAD_COLOR = '#3b3c3f'
const MARK_COLOR = '#eeeeea'
const SIDEWALK_COLOR = '#b3aea4'
/** The inside of a block, until its buildings come (step 2). */
const LOT_COLOR = '#7d8166'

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
  const city = useMemo(
    () => buildCity({ tiers, field, layout, roof, surroundings, facade, site, exits, towers, operation }),
    [tiers, field, layout, roof, surroundings, facade, site, exits, towers, operation],
  )
  const pieces = useMemo(() => {
    if (!city) return null
    return {
      roads: city.roads.map((r) => flat(r, ASPHALT_Y, ROAD_COLOR)),
      marks: city.marks.map(markPiece),
      // The whole block as a slab at curb height (its edge is the sidewalk), the inside on top.
      walks: city.blocks.map((b) => ({ ...flat(b, 0, SIDEWALK_COLOR), height: CURB_HEIGHT })),
      lots: city.blocks.map((b) => flat(inside(b), CURB_HEIGHT + 0.01, LOT_COLOR)),
    }
  }, [city])
  if (!pieces) return null
  return (
    <group name="city">
      <Pieces pieces={pieces.roads} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={pieces.marks} geometry={FLAT_SQUARE} material={PLAIN} />
      <Pieces pieces={pieces.walks} geometry={BOX} material={PLAIN} />
      <Pieces pieces={pieces.lots} geometry={FLAT_SQUARE} material={PLAIN} />
    </group>
  )
}
