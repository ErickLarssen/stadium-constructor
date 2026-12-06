// The club crest painted on the grass inside the center circle (phase 19, step 3), as big as fits
// (core/crest.ts centerCrestSize). A thin flat square with the crest on a transparent canvas,
// between the grass and the white lines. It reads upright from the main side (west), where the
// TV cameras are: the top of the crest points east (+z). Paint on grass is not quite opaque.

import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { centerCrestSize, crestColors } from '../core/crest'
import { useStadiumStore } from '../store/useStadiumStore'
import { drawCrestOnCanvas } from './crestCanvas'

const PICTURE = 1024
/** Between the grass (0.02) and the lines (0.04). */
const PAINT_Y = 0.03
const PAINT_OPACITY = 0.88

export default function CenterCrest() {
  const crest = useStadiumStore((state) => state.spec.crest)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const show = crest?.centerCircle === true

  const map = useMemo(() => {
    if (!crest || !show) return null
    const canvas = document.createElement('canvas')
    canvas.width = PICTURE
    canvas.height = PICTURE
    drawCrestOnCanvas(canvas.getContext('2d')!, crest, crestColors(crest, clubColors), 0, 0, PICTURE)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }, [crest, clubColors, show])
  useEffect(() => () => map?.dispose(), [map])

  if (!crest || !map) return null
  const size = centerCrestSize(crest.shape)
  // Flat on the ground, then half a turn: the top of the picture points to +z (east), its right to -x.
  return (
    <mesh position={[0, PAINT_Y, 0]} rotation={[-Math.PI / 2, 0, Math.PI]}>
      <planeGeometry args={[size, size]} />
      <meshLambertMaterial map={map} transparent opacity={PAINT_OPACITY} depthWrite={false} />
    </mesh>
  )
}
