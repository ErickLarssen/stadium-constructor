// The retractable roof: two panels over the field on two rail trusses (core/retractableRoof.ts).
// Opening or closing only MOVES the panels (a few seconds of animation); the shapes are
// rebuilt only when the roof, the tiers, the field or the shape change, and old ones are disposed.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Group, Mesh } from 'three'
import { buildRetractableRoof, RETRACT_SECONDS } from '../core/retractableRoof'
import { stadiumRoofSpans } from '../core/roofGeometry'
import { roofWarp } from '../core/roofShape'
import { resolvePlanLayout } from '../core/sectionPlan'
import { resolveTiers } from '../core/tierLayout'
import { roofLook, roofPalette } from '../core/catalog/roofs'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

const STEEL_COLOR = '#8a8f96'

export default function RetractableRoof() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const coverage = useStadiumStore((state) => state.spec.roof.coverage)
  const sectionCoverage = useStadiumStore((state) => state.spec.roof.sectionCoverage)
  const reach = useStadiumStore((state) => state.spec.roof.reach)
  const style = useStadiumStore((state) => state.spec.roof.style)
  const on = useStadiumStore((state) => state.spec.roof.retractable !== undefined)
  const closed = useStadiumStore((state) => state.spec.roof.retractable?.closed ?? false)
  const design = useStadiumStore((state) => state.spec.roof.design)
  const look = roofLook({ style, design })
  // With a roof of the catalogue, the panels have its main color.
  const color = useStadiumStore(({ spec }) => {
    const own = roofLook(spec.roof)
    return typeof own === 'string' ? spec.roof.color : roofPalette(own, spec.roof, spec.meta.colors).main
  })
  const translucent = useStadiumStore((state) => state.spec.roof.material === 'translucent')

  const points = useStadiumStore((state) => state.spec.roof.points)

  const parts = useMemo(() => {
    if (!on) return null
    const layout = resolvePlanLayout({ layout: layoutSpec, tiers, field })
    const spans = stadiumRoofSpans(resolveTiers(tiers), { coverage, sectionCoverage, reach }, layout)
    const data = buildRetractableRoof(spans, field, layout, look, roofWarp({ tiers, field, layout: layoutSpec, roof: { points, style, design } }))
    if (!data) return null
    return {
      rails: toBufferGeometry(data.rails),
      panels: data.panels.map(toBufferGeometry),
      ribs: data.ribs.map(toBufferGeometry),
      skirts: toBufferGeometry(data.skirts),
      slide: data.slide,
    }
  }, [on, tiers, field, layoutSpec, coverage, sectionCoverage, reach, style, design, look, points])
  useEffect(
    () => () => {
      parts?.rails.dispose()
      parts?.panels.forEach((g) => g.dispose())
      parts?.ribs.forEach((g) => g.dispose())
      parts?.skirts.dispose()
    },
    [parts],
  )

  // 0 = open, 1 = closed. Starts where the spec says (no animation when a stadium is loaded).
  const amount = useRef(closed ? 1 : 0)
  const groups = useRef<(Group | null)[]>([])
  const skirts = useRef<Mesh | null>(null)
  useFrame((_, delta) => {
    if (!parts) return
    const target = closed ? 1 : 0
    const step = delta / RETRACT_SECONDS
    amount.current = target > amount.current ? Math.min(target, amount.current + step) : Math.max(target, amount.current - step)
    // Smooth start and stop.
    const t = amount.current
    const eased = t * t * (3 - 2 * t)
    groups.current.forEach((group, i) => {
      if (group) group.position.z = parts.slide[i] * (1 - eased)
    })
    // The skirts only when fully closed.
    if (skirts.current) skirts.current.visible = amount.current >= 1
  })

  if (!parts) return null
  return (
    <group>
      <mesh geometry={parts.rails}>
        <meshLambertMaterial color={STEEL_COLOR} />
      </mesh>
      <mesh ref={skirts} geometry={parts.skirts} visible={closed} renderOrder={translucent ? 1 : 0}>
        <meshLambertMaterial
          key={translucent ? 'translucent' : 'opaque'}
          color={color}
          transparent={translucent}
          opacity={translucent ? 0.5 : 1}
          depthWrite={!translucent}
        />
      </mesh>
      {parts.panels.map((panel, i) => (
        <group key={i} ref={(group) => void (groups.current[i] = group)}>
          <mesh geometry={panel} renderOrder={translucent ? 1 : 0}>
            <meshLambertMaterial
              key={translucent ? 'translucent' : 'opaque'}
              color={color}
              transparent={translucent}
              opacity={translucent ? 0.5 : 1}
              depthWrite={!translucent}
            />
          </mesh>
          <mesh geometry={parts.ribs[i]}>
            <meshLambertMaterial color={STEEL_COLOR} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
