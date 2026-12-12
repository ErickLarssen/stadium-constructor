// Draws a roof of the catalogue (phase 30; core/catalog/roofs.ts): its surface in the colors of the
// design, the band along its front edge and its repeated pieces (panels, bars, cables). Roof.tsx builds the shapes (with the
// wall and the frame) and places each piece of roof; here only looks: a new color rebuilds no shape.

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { BufferAttribute, type BufferGeometry, Color, DoubleSide, type MeshLambertMaterial } from 'three'
import { buildRoofBars } from '../core/catalog/roofBars'
import { buildRoofCrown } from '../core/catalog/roofCrown'
import { buildRoofPieces } from '../core/catalog/roofPieces'
import type { RoofDesign } from '../core/catalog/roofTypes'
import { type Palette, toneHex } from '../core/catalog/tones'
import { useStadiumStore } from '../store/useStadiumStore'
import CatalogPieces from './CatalogPieces'
import { nightAmount } from './nightAmount'
import { CORRUGATION } from './roofTexture'

/** How much of the light each see-through finish keeps. */
const OPACITY = { glass: 0.45, fabric: 0.94 } as const

export function CatalogRoofSurface({ geometry, tones, design, palette }: { geometry: BufferGeometry; tones: Float32Array; design: RoofDesign; palette: Palette }) {
  const { surface, finish } = design
  useLayoutEffect(() => {
    const colors = (surface.colors ?? ['main' as const]).map((tone) => new Color(toneHex(tone, palette)))
    const data = new Float32Array(tones.length * 3)
    tones.forEach((tone, i) => colors[tone].toArray(data, i * 3))
    geometry.setAttribute('color', new BufferAttribute(data, 3))
  }, [geometry, tones, surface, palette])
  const opacity = finish === 'glass' || finish === 'fabric' ? OPACITY[finish] : 1
  return (
    <mesh geometry={geometry} renderOrder={opacity < 1 ? 1 : 0}>
      <meshPhongMaterial
        key={`${finish}${surface.ribs ? 'ribs' : ''}`}
        vertexColors
        map={surface.ribs ? CORRUGATION : null}
        specular={finish === 'satin' ? '#6a7076' : finish === 'glass' ? '#ffffff' : '#000000'}
        shininess={finish === 'satin' ? 35 : 90}
        side={DoubleSide}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={finish !== 'glass'}
      />
    </mesh>
  )
}

export function CatalogRoofEdge({ geometry, edge, palette }: { geometry: BufferGeometry; edge: NonNullable<RoofDesign['edge']>; palette: Palette }) {
  const material = useRef<MeshLambertMaterial>(null)
  const color = toneHex(edge.color, palette)
  useFrame(() => {
    if (material.current) material.current.emissiveIntensity = (edge.glow ?? 0) * nightAmount.current
  })
  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial ref={material} color={color} emissive={color} emissiveIntensity={0} />
    </mesh>
  )
}

export function CatalogRoofPieces({ palette }: { palette: Palette }) {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const { style, design, points, coverage, sectionCoverage, reach, color } = roof
  // Not the two colors of the design: they do not change the shapes.
  const layers = useMemo(
    () => {
      const spec = { tiers, field, layout, roof: { style, design, points, coverage, sectionCoverage, reach, color } }
      const crown = buildRoofCrown(spec)
      return [...buildRoofPieces(spec), ...buildRoofBars(spec), ...(crown ? [crown] : [])]
    },
    [tiers, field, layout, style, design, points, coverage, sectionCoverage, reach, color],
  )
  return layers.map(({ layer, pieces }, i) => <CatalogPieces key={`${design}${i}`} layer={layer} pieces={pieces} palette={palette} />)
}
