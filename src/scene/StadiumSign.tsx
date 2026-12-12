// The stadium sign (core/stadiumSign.ts says where). Each side's text (phase 27, step 5: its own
// free text or the stadium name) is drawn once on a canvas with a system font (no font download), in
// the sign color (default: club secondary), on a board of the background color or, without one, on
// a transparent background with a dark outline; the club crest on its left when there is one
// (phase 19). Redrawn only when a text, a color or the crest changes. The picture carries its own
// colors (the material is white). At night the sign glows (it follows nightAmount, like the LED facade).

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, type MeshLambertMaterial, SRGBColorSpace } from 'three'
import { type Crest, crestColors } from '../core/crest'
import { buildStadiumSign, type SignSide, signPictureLayout, signTexts } from '../core/stadiumSign'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { drawCrestOnCanvas } from './crestCanvas'
import { nightAmount } from './nightAmount'

const FONT_SIZE = 160
const FONT = `900 ${FONT_SIZE}px "Arial Black", "Segoe UI", Arial, sans-serif`
const PADDING = 0.15
const OUTLINE = FONT_SIZE * 0.1
const OUTLINE_COLOR = '#15171a'
const NIGHT_GLOW = 0.9

/** The sign picture as a texture, and its shape (width / height). */
function drawText(
  text: string,
  color: string,
  background: string | undefined,
  crest: Crest | undefined,
  colors: [string, string, string] | undefined,
  image: HTMLCanvasElement | null,
): { map: CanvasTexture; aspect: number; tall: number } | null {
  const clean = text.trim().toUpperCase()
  if (!clean) return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = FONT
  const height = Math.round(FONT_SIZE * (1 + PADDING))
  const textWidth = Math.ceil(ctx.measureText(clean).width + FONT_SIZE * PADDING)
  const layout = signPictureLayout(textWidth, height, crest !== undefined && colors !== undefined)
  // Too long for one canvas: everything shrinks together.
  const scale = Math.min(1, 4096 / layout.width)
  canvas.width = Math.ceil(layout.width * scale)
  canvas.height = Math.ceil(layout.height)
  if (background) {
    // A board behind everything, with rounded corners.
    const radius = canvas.height * 0.12
    ctx.fillStyle = background
    ctx.beginPath()
    ctx.roundRect(0, 0, canvas.width, canvas.height, radius)
    ctx.fill()
  }
  if (crest && colors && layout.crest) {
    // A little smaller than its square, so the dark outline (like the letters') fits in the picture.
    const box = layout.crest.size * scale
    const size = box - OUTLINE * scale
    drawCrestOnCanvas(ctx, crest, colors, layout.crest.x * scale + (box - size) / 2, (layout.height - size) / 2, size, {
      width: OUTLINE * scale,
      color: OUTLINE_COLOR,
    }, image)
  }
  ctx.font = FONT
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const x = layout.textX * scale
  const y = layout.textY + FONT_SIZE * 0.04
  const maxWidth = (textWidth - FONT_SIZE * PADDING * 0.5) * scale
  // A dark outline around the letters: readable on any wall (a bright LED facade included). The
  // outline stays dark (at night it barely glows).
  // On a board the letters need no outline.
  if (!background) {
    ctx.strokeStyle = OUTLINE_COLOR
    ctx.lineWidth = OUTLINE
    ctx.lineJoin = 'round'
    ctx.strokeText(clean, x, y, maxWidth)
  }
  ctx.fillText(clean, x, y, maxWidth)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return { map, aspect: canvas.width / canvas.height, tall: layout.tall }
}

export default function StadiumSign() {
  const sign = useStadiumStore((state) => state.spec.sign)
  const meta = useStadiumStore((state) => state.spec.meta)
  const texts = useMemo(() => signTexts({ sign, meta }), [sign, meta])
  return (
    <>
      {texts.map(({ side, text }) => (
        <OneSideSign key={side} side={side} text={text} />
      ))}
    </>
  )
}

/** The sign of one side: its own picture (its own text, so its own shape) and strip. */
function OneSideSign({ side, text: words }: { side: SignSide; text: string }) {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const decoration = useStadiumStore((state) => state.spec.decoration)
  const sign = useStadiumStore((state) => state.spec.sign)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const crest = useStadiumStore((state) => state.spec.crest)
  const image = useCrestImageStore((state) => state.image)
  const color = sign?.textColor ?? clubColors.secondary
  const background = sign?.background

  const text = useMemo(
    () => drawText(words, color, background, crest, crest ? crestColors(crest, clubColors) : undefined, image),
    [words, color, background, crest, clubColors, image],
  )
  useEffect(() => () => text?.map.dispose(), [text])

  const geometry = useMemo(() => {
    if (!text || !sign) return null
    const mesh = buildStadiumSign({ tiers, field, layout, roof, sign, facade, decoration }, text.aspect, text.tall, side)
    if (mesh.positions.length === 0) return null
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(mesh.positions, 3))
    result.setAttribute('normal', new BufferAttribute(mesh.normals, 3))
    result.setAttribute('uv', new BufferAttribute(mesh.uvs, 2))
    result.computeBoundingSphere()
    return result
  }, [text, tiers, field, layout, roof, sign, facade, decoration, side])
  useEffect(() => () => geometry?.dispose(), [geometry])

  const material = useRef<MeshLambertMaterial>(null)
  const emissive = useMemo(() => new Color('#ffffff'), [])
  useFrame(() => {
    if (material.current) material.current.emissiveIntensity = NIGHT_GLOW * nightAmount.current
  })

  if (!text || !geometry) return null
  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial ref={material} map={text.map} color="#ffffff" emissive={emissive} emissiveMap={text.map} transparent alphaTest={0.4} side={DoubleSide} />
    </mesh>
  )
}
