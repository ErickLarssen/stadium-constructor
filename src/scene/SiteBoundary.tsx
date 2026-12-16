// The edge of the lot (phase 32): a low concrete curb around it, red on a side the stadium passes.
// Step 2: past each side that faces a street, a sidewalk, the road with its dashed middle line and
// the far sidewalk; where two streets meet they cross (core/siteStreets.ts). A few boxes and one
// InstancedMesh for the painted marks (dashes and zebra crossings); it only reads the spec.

import { useLayoutEffect, useMemo, useRef } from 'react'
import { type InstancedMesh, Matrix4 } from 'three'
import { siteEdges, siteMargins, siteNeeds, SITE_SIDES, type SiteSide } from '../core/site'
import { CURB_WIDTH, type PlanRect, streetPieces } from '../core/siteStreets'
import { useStadiumStore } from '../store/useStadiumStore'

/** Sizes and colors (a look). */
const CURB_HEIGHT = 0.3
const CURB_COLOR = '#b9b6ae'
const OVER_COLOR = '#d63b2f'
const SIDEWALK_HEIGHT = 0.15
const SIDEWALK_COLOR = '#a9a59c'
const ROAD_COLOR = '#3b3d40'
const ROAD_Y = 0.02
const DASH_COLOR = '#e8e4d8'

type Box = { key: string; position: [number, number, number]; size: [number, number, number]; color: string }

export default function SiteBoundary() {
  const site = useStadiumStore((state) => state.spec.site)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const exits = useStadiumStore((state) => state.spec.exits)
  const towers = useStadiumStore((state) => state.spec.towers)

  const { boxes, dashes } = useMemo(() => {
    const boxes: Box[] = []
    const dashes: Matrix4[] = []
    if (!site) return { boxes, dashes }
    const margins = siteMargins(site, siteNeeds({ tiers, field, layout, roof, facade, exits, towers, site }))
    const edges = siteEdges(site)
    const [cx, cz] = [site.offsetX, site.offsetZ]
    // A strip parallel to one side, from `from` to `to` meters past the lot line, `extra` past the corners.
    const strip = (side: SiteSide, from: number, to: number, height: number, extra: number): Pick<Box, 'position' | 'size'> => {
      const alongX = side === 'east' || side === 'west'
      const sign = side === 'north' || side === 'east' ? 1 : -1
      const middle = sign * (edges[side] + (from + to) / 2)
      const depth = to - from
      return alongX
        ? { position: [cx, height / 2, middle], size: [site.length + 2 * extra, height, depth] }
        : { position: [middle, height / 2, cz], size: [depth, height, site.width + 2 * extra] }
    }
    for (const side of SITE_SIDES) {
      // Each curb runs the full side, past the corners, so they close.
      boxes.push({ key: `curb-${side}`, ...strip(side, 0, CURB_WIDTH, CURB_HEIGHT, CURB_WIDTH), color: margins[side] < -0.05 ? OVER_COLOR : CURB_COLOR })
    }
    const flat = (piece: PlanRect, key: string, height: number, color: string): Box => ({
      key,
      position: [(piece.x0 + piece.x1) / 2, height / 2, (piece.z0 + piece.z1) / 2],
      size: [piece.x1 - piece.x0, height, piece.z1 - piece.z0],
      color,
    })
    const pieces = streetPieces(site)
    pieces.walks.forEach((piece, i) => boxes.push(flat(piece, `walk-${i}`, SIDEWALK_HEIGHT, SIDEWALK_COLOR)))
    pieces.roads.forEach((piece, i) => boxes.push(flat(piece, `road-${i}`, ROAD_Y, ROAD_COLOR)))
    for (const m of pieces.marks) {
      dashes.push(new Matrix4().makeScale(m.x1 - m.x0, 1, m.z1 - m.z0).setPosition((m.x0 + m.x1) / 2, ROAD_Y + 0.01, (m.z0 + m.z1) / 2))
    }
    return { boxes, dashes }
  }, [site, tiers, field, layout, roof, facade, exits, towers])

  const dashMesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = dashMesh.current
    if (!mesh) return
    dashes.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
  }, [dashes])

  return (
    <group>
      {boxes.map(({ key, position, size, color }) => (
        <mesh key={key} position={position}>
          <boxGeometry args={size} />
          <meshLambertMaterial color={color} />
        </mesh>
      ))}
      {dashes.length > 0 && (
        <instancedMesh key={dashes.length} ref={dashMesh} args={[undefined, undefined, dashes.length]}>
          <boxGeometry args={[1, 0.01, 1]} />
          <meshLambertMaterial color={DASH_COLOR} />
        </instancedMesh>
      )}
    </group>
  )
}
