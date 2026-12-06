// The stadium name sign (core/stadiumSign.ts says where). The text is drawn once on a canvas
// with a system font (no font download), in the club secondary color on a transparent
// background (with a dark outline), and redrawn only when the name or the color changes. At night the letters glow
// (they follow nightAmount, like the LED facade).

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, type MeshLambertMaterial, SRGBColorSpace } from 'three'
import { buildStadiumSign } from '../core/stadiumSign'
import { useStadiumStore } from '../store/useStadiumStore'
import { nightAmount } from './nightAmount'

const FONT_SIZE = 160
const FONT = `900 ${FONT_SIZE}px "Arial Black", "Segoe UI", Arial, sans-serif`
const PADDING = 0.15
const OUTLINE = FONT_SIZE * 0.1
const NIGHT_GLOW = 0.9

/** The text as a texture, and its shape (width / height). */
function drawText(text: string): { map: CanvasTexture; aspect: number } | null {
  const clean = text.trim().toUpperCase()
  if (!clean) return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = FONT
  const height = Math.round(FONT_SIZE * (1 + PADDING))
  const width = Math.ceil(ctx.measureText(clean).width + FONT_SIZE * PADDING)
  canvas.width = Math.min(4096, width)
  canvas.height = height
  ctx.font = FONT
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const x = canvas.width / 2
  const y = height / 2 + FONT_SIZE * 0.04
  const maxWidth = canvas.width - FONT_SIZE * PADDING * 0.5
  // A dark outline around the letters: readable on any wall (a bright LED facade included). The
  // material color tints only the light fill; the outline stays dark and does not glow.
  ctx.strokeStyle = '#15171a'
  ctx.lineWidth = OUTLINE
  ctx.lineJoin = 'round'
  ctx.strokeText(clean, x, y, maxWidth)
  ctx.fillText(clean, x, y, maxWidth)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return { map, aspect: canvas.width / canvas.height }
}

export default function StadiumSign() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const decoration = useStadiumStore((state) => state.spec.decoration)
  const sign = useStadiumStore((state) => state.spec.sign)
  const name = useStadiumStore((state) => state.spec.meta.stadiumName)
  const color = useStadiumStore((state) => state.spec.meta.colors.secondary)

  const text = useMemo(() => (sign ? drawText(name) : null), [sign, name])
  useEffect(() => () => text?.map.dispose(), [text])

  const geometry = useMemo(() => {
    if (!text) return null
    const mesh = buildStadiumSign({ tiers, field, layout, roof, sign, facade, decoration }, text.aspect)
    if (mesh.positions.length === 0) return null
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(mesh.positions, 3))
    result.setAttribute('normal', new BufferAttribute(mesh.normals, 3))
    result.setAttribute('uv', new BufferAttribute(mesh.uvs, 2))
    result.computeBoundingSphere()
    return result
  }, [text, tiers, field, layout, roof, sign, facade, decoration])
  useEffect(() => () => geometry?.dispose(), [geometry])

  const material = useRef<MeshLambertMaterial>(null)
  const emissive = useMemo(() => new Color(color), [color])
  useFrame(() => {
    if (material.current) material.current.emissiveIntensity = NIGHT_GLOW * nightAmount.current
  })

  if (!text || !geometry) return null
  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial ref={material} map={text.map} color={color} emissive={emissive} emissiveMap={text.map} transparent alphaTest={0.4} side={DoubleSide} />
    </mesh>
  )
}
