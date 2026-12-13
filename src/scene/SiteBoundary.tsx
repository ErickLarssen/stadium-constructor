// The edge of the lot (phase 32): a low concrete curb around it, red on a side the stadium passes.
// Four boxes; it only reads the spec.

import { useMemo } from 'react'
import { siteEdges, siteMargins, SITE_SIDES, stadiumExtents } from '../core/site'
import { useStadiumStore } from '../store/useStadiumStore'

/** Size of the curb (a look). */
const CURB_WIDTH = 0.6
const CURB_HEIGHT = 0.3
const CURB_COLOR = '#b9b6ae'
const OVER_COLOR = '#d63b2f'

export default function SiteBoundary() {
  const site = useStadiumStore((state) => state.spec.site)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const exits = useStadiumStore((state) => state.spec.exits)
  const towers = useStadiumStore((state) => state.spec.towers)

  const curbs = useMemo(() => {
    if (!site) return []
    const margins = siteMargins(site, stadiumExtents({ tiers, field, layout, roof, facade, exits, towers }))
    const edges = siteEdges(site)
    const [cx, cz] = [site.offsetX, site.offsetZ]
    return SITE_SIDES.map((side) => {
      const alongX = side === 'east' || side === 'west'
      // Each curb runs the full side, past the corners, so they close.
      const position: [number, number, number] =
        side === 'north' ? [edges.north + CURB_WIDTH / 2, CURB_HEIGHT / 2, cz]
        : side === 'south' ? [-edges.south - CURB_WIDTH / 2, CURB_HEIGHT / 2, cz]
        : side === 'east' ? [cx, CURB_HEIGHT / 2, edges.east + CURB_WIDTH / 2]
        : [cx, CURB_HEIGHT / 2, -edges.west - CURB_WIDTH / 2]
      const size: [number, number, number] = alongX ? [site.length + 2 * CURB_WIDTH, CURB_HEIGHT, CURB_WIDTH] : [CURB_WIDTH, CURB_HEIGHT, site.width + 2 * CURB_WIDTH]
      return { side, position, size, over: margins[side] < -0.05 }
    })
  }, [site, tiers, field, layout, roof, facade, exits, towers])

  return (
    <group>
      {curbs.map(({ side, position, size, over }) => (
        <mesh key={side} position={position}>
          <boxGeometry args={size} />
          <meshLambertMaterial color={over ? OVER_COLOR : CURB_COLOR} />
        </mesh>
      ))}
    </group>
  )
}
