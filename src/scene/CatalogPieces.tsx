// The repeated pieces of a catalogue design (core/catalog/), shared by the facades and the roofs: one
// InstancedMesh per layer. A new color only recolors them; per frame only the night glow changes.

import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { type BufferGeometry, Color, type InstancedMesh, MeshLambertMaterial, SRGBColorSpace } from 'three'
import { colorRamp } from '../core/catalog/paintPicture'
import type { LayerPieces } from '../core/catalog/pieces'
import { pieceShape } from '../core/catalog/shapes'
import { type Palette, toneHex } from '../core/catalog/tones'
import type { LayerColors, PieceShape } from '../core/catalog/types'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'

/** How bright a design with glow 1 gets at night. */
const GLOW = 0.9

const geometries = new Map<PieceShape, BufferGeometry>()
function shapeGeometry(shape: PieceShape): BufferGeometry {
  let geometry = geometries.get(shape)
  if (!geometry) geometries.set(shape, (geometry = toBufferGeometry(pieceShape(shape))))
  return geometry
}

/** The glow of every piece has its own color: the emissive light is multiplied by the instance color. */
function pieceMaterial(layer: LayerColors): MeshLambertMaterial {
  const opacity = layer.opacity ?? 1
  const material = new MeshLambertMaterial({ transparent: opacity < 1, opacity, emissive: '#ffffff', emissiveIntensity: 0 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )\n  totalEmissiveRadiance *= vColor.rgb;\n#endif',
    )
  }
  return material
}

export default function CatalogPieces({ layer, pieces, palette }: { layer: LayerColors; pieces: LayerPieces; palette: Palette }) {
  const ref = useRef<InstancedMesh>(null)
  const count = pieces.tones.length
  const material = useMemo(() => pieceMaterial(layer), [layer])
  const materialRef = useRef<MeshLambertMaterial>(null)
  useEffect(() => () => material.dispose(), [material])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(pieces.matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [pieces])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const ramp = colorRamp(layer.colors.map((tone) => toneHex(tone, palette)))
    const color = new Color()
    for (let i = 0; i < count; i++) {
      const [r, g, b] = ramp(pieces.tones[i])
      const shade = pieces.shades[i]
      mesh.setColorAt(i, color.setRGB(Math.min(1, (r / 255) * shade), Math.min(1, (g / 255) * shade), Math.min(1, (b / 255) * shade), SRGBColorSpace))
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [pieces, palette, layer, count])
  useFrame(() => {
    if (materialRef.current) materialRef.current.emissiveIntensity = GLOW * (layer.glow ?? 0) * nightAmount.current
  })
  if (count === 0) return null
  return (
    // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
    <instancedMesh key={`${pieces.shape}${count}`} ref={ref} args={[shapeGeometry(pieces.shape), undefined, count]}>
      <primitive object={material} ref={materialRef} attach="material" />
    </instancedMesh>
  )
}
