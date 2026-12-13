// The edge of the lot (phase 32): a low concrete curb around it, red on a side the stadium passes.
// Step 2: past each side that faces a street, a sidewalk, the road with its dashed middle line and
// the far sidewalk. A few boxes and one InstancedMesh for the dashes; it only reads the spec.

import { useLayoutEffect, useMemo, useRef } from 'react'
import { type InstancedMesh, Matrix4 } from 'three'
import { siteEdges, siteMargins, siteNeeds, SITE_SIDES, type SiteSide } from '../core/site'
import { SIDEWALK_WIDTH, STREET_ROAD_WIDTH } from '../core/siteLimits'
import { useStadiumStore } from '../store/useStadiumStore'

/** Sizes and colors (a look). */
const CURB_WIDTH = 0.6
const CURB_HEIGHT = 0.3
const CURB_COLOR = '#b9b6ae'
const OVER_COLOR = '#d63b2f'
const SIDEWALK_HEIGHT = 0.15
const SIDEWALK_COLOR = '#a9a59c'
const ROAD_COLOR = '#3b3d40'
const ROAD_Y = 0.02
const DASH_COLOR = '#e8e4d8'
const DASH = { length: 3, gap: 6, width: 0.15 }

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
    const streets = new Set(site.streets ?? [])
    const [cx, cz] = [site.offsetX, site.offsetZ]
    const reach = 2 * SIDEWALK_WIDTH + STREET_ROAD_WIDTH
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
      if (!streets.has(side)) continue
      // The street runs on past the corners of the lot, as far as it is wide.
      boxes.push({ key: `walk-near-${side}`, ...strip(side, CURB_WIDTH, SIDEWALK_WIDTH, SIDEWALK_HEIGHT, reach), color: SIDEWALK_COLOR })
      boxes.push({ key: `road-${side}`, ...strip(side, SIDEWALK_WIDTH, SIDEWALK_WIDTH + STREET_ROAD_WIDTH, ROAD_Y, reach), color: ROAD_COLOR })
      boxes.push({ key: `walk-far-${side}`, ...strip(side, SIDEWALK_WIDTH + STREET_ROAD_WIDTH, reach, SIDEWALK_HEIGHT, reach), color: SIDEWALK_COLOR })
      const alongX = side === 'east' || side === 'west'
      const sign = side === 'north' || side === 'east' ? 1 : -1
      const line = sign * (edges[side] + SIDEWALK_WIDTH + STREET_ROAD_WIDTH / 2)
      const half = (alongX ? site.length : site.width) / 2 + reach
      const center = alongX ? cx : cz
      for (let s = -half + DASH.gap / 2; s + DASH.length < half; s += DASH.length + DASH.gap) {
        const at = center + s + DASH.length / 2
        const m = new Matrix4()
        if (alongX) m.makeScale(DASH.length, 1, DASH.width).setPosition(at, ROAD_Y + 0.01, line)
        else m.makeScale(DASH.width, 1, DASH.length).setPosition(line, ROAD_Y + 0.01, at)
        dashes.push(m)
      }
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
