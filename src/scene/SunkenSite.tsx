// The sunken stadium (phase 32): what fills the ground around it (core/sunkenSite.ts). The flat
// ground at street level is drawn by Field.tsx; here, the retaining wall around the stadium, the hill,
// the lake with its edge (wall or slope) and footbridges, and the doors at street level. It only reads the spec.

import { useEffect, useMemo } from 'react'
import { lotEdges } from '../core/siteCut'
import { BRIDGE_DECK, BRIDGE_RAILING, BRIDGE_WIDTH, fillFaces, footbridges, lakeLevel, PORTAL, pitEdge, stadiumFootprint, streetDoors } from '../core/sunkenSite'
import { useStadiumStore } from '../store/useStadiumStore'
import { polygonPlane, rectPoints } from './polygonPlane'
import { toBufferGeometry } from './toBufferGeometry'

/** Colors (a look). */
const WALL_COLOR = '#a8a49b'
const SLOPE_COLOR = '#738f4c'
const HILL_COLOR = '#6f8f47'
const WATER_COLOR = '#3e6f86'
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

  const fill = useMemo(() => {
    const faces = fillFaces({ tiers, field, layout, roof, facade, site })
    return faces ? { wall: toBufferGeometry(faces.wall), hill: faces.hill ? toBufferGeometry(faces.hill) : null } : null
  }, [tiers, field, layout, roof, facade, site])
  useEffect(
    () => () => {
      fill?.wall.dispose()
      fill?.hill?.dispose()
    },
    [fill],
  )

  // The lake: the lot with the stadium cut out, at the level of the water.
  const water = useMemo(() => {
    const level = lakeLevel(site)
    if (level === null || !site) return null
    const e = lotEdges(site)
    return { level, geometry: polygonPlane(rectPoints(-e.south, e.north, -e.west, e.east), [stadiumFootprint({ tiers, field, layout, roof, facade, site })]) }
  }, [tiers, field, layout, roof, facade, site])
  useEffect(() => () => water?.geometry.dispose(), [water])

  const boxes = useMemo(() => {
    const spec = { tiers, field, layout, roof, facade, site }
    const out: Box[] = []
    for (const bridge of footbridges(spec)) {
      const alongX = bridge.side === 'north' || bridge.side === 'south'
      const sign = bridge.side === 'north' || bridge.side === 'east' ? 1 : -1
      const length = bridge.from - bridge.to
      const middle = (sign * (bridge.from + bridge.to)) / 2
      const at = (across: number, y: number): [number, number, number] => (alongX ? [middle, y, across] : [across, y, middle])
      const size = (along: number, height: number, across: number): [number, number, number] => (alongX ? [along, height, across] : [across, height, along])
      out.push({ key: `deck-${bridge.side}`, position: at(0, bridge.y - BRIDGE_DECK / 2), size: size(length, BRIDGE_DECK, BRIDGE_WIDTH), color: DECK_COLOR })
      for (const s of [-1, 1]) {
        out.push({ key: `rail-${bridge.side}-${s}`, position: at((s * (BRIDGE_WIDTH - RAIL)) / 2, bridge.y + BRIDGE_RAILING / 2), size: size(length, BRIDGE_RAILING, RAIL), color: RAILING_COLOR })
      }
    }
    // The doorways on the wall at street level, a little outside it.
    for (const door of streetDoors(spec)) {
      const alongX = door.side === 'north' || door.side === 'south'
      const at = (door.side === 'north' || door.side === 'east' ? 1 : -1) * (door.at + 0.05)
      out.push({
        key: `portal-${door.side}`,
        position: alongX ? [at, door.y + PORTAL.height / 2, 0] : [0, door.y + PORTAL.height / 2, at],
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
      {fill && (
        <mesh geometry={fill.wall}>
          <meshLambertMaterial color={WALL_COLOR} />
        </mesh>
      )}
      {fill?.hill && (
        <mesh geometry={fill.hill}>
          <meshLambertMaterial color={HILL_COLOR} />
        </mesh>
      )}
      {water && (
        <mesh geometry={water.geometry} position={[0, water.level, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshPhongMaterial color={WATER_COLOR} shininess={80} specular="#9fb8c4" />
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
