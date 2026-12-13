// The sunken stadium (phase 32, step 3): the wall or slope at the edge of the pit and the footbridges
// at street level (core/sunkenSite.ts). It only reads the spec.

import { useEffect, useMemo } from 'react'
import { BRIDGE_DECK, BRIDGE_RAILING, BRIDGE_WIDTH, footbridges, PORTAL, pitEdge } from '../core/sunkenSite'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

/** Colors (a look). */
const WALL_COLOR = '#a8a49b'
const SLOPE_COLOR = '#738f4c'
const DECK_COLOR = '#b4b0a6'
const RAILING_COLOR = '#6b6e72'
const PORTAL_COLOR = '#1c1d20'
const RAIL = 0.15

type Box = { key: string; position: [number, number, number]; size: [number, number, number]; color: string }

export default function SunkenSite() {
  const site = useStadiumStore((state) => state.spec.site)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)

  const edge = useMemo(() => {
    const data = site ? pitEdge(site) : null
    return data ? toBufferGeometry(data) : null
  }, [site])
  useEffect(() => () => edge?.dispose(), [edge])

  const boxes = useMemo(() => {
    const out: Box[] = []
    for (const bridge of footbridges({ tiers, field, layout, roof, facade, site })) {
      const alongX = bridge.side === 'north' || bridge.side === 'south'
      const sign = bridge.side === 'north' || bridge.side === 'east' ? 1 : -1
      const length = bridge.from - bridge.to
      const middle = (sign * (bridge.from + bridge.to)) / 2
      const at = (across: number, y: number): [number, number, number] => (alongX ? [middle, y, across] : [across, y, middle])
      const size = (along: number, height: number, across: number): [number, number, number] => (alongX ? [along, height, across] : [across, height, along])
      out.push({ key: `deck-${bridge.side}`, position: at(0, bridge.y - BRIDGE_DECK / 2), size: size(length, BRIDGE_DECK, BRIDGE_WIDTH), color: DECK_COLOR })
      for (const s of [-1, 1]) {
        out.push({ key: `rail-${bridge.side}-${s}`, position: at((s * (BRIDGE_WIDTH - RAIL)) / 2, bridge.y + BRIDGE_RAILING / 2, ), size: size(length, BRIDGE_RAILING, RAIL), color: RAILING_COLOR })
      }
      // The doorway on the wall, a little outside it.
      const door = sign * (bridge.to + 0.05)
      out.push({
        key: `portal-${bridge.side}`,
        position: alongX ? [door, bridge.y + PORTAL.height / 2, 0] : [0, bridge.y + PORTAL.height / 2, door],
        size: alongX ? [0.1, PORTAL.height, PORTAL.width] : [PORTAL.width, PORTAL.height, 0.1],
        color: PORTAL_COLOR,
      })
    }
    return out
  }, [tiers, field, layout, roof, facade, site])

  if (!site?.sunken) return null
  return (
    <group>
      {edge && (
        <mesh geometry={edge}>
          <meshLambertMaterial color={site.sunken.edge === 'slope' ? SLOPE_COLOR : WALL_COLOR} />
        </mesh>
      )}
      {boxes.map(({ key, position, size, color }) => (
        <mesh key={key} position={position}>
          <boxGeometry args={size} />
          <meshLambertMaterial color={color} />
        </mesh>
      ))}
    </group>
  )
}
