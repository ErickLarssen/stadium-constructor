// Draws a facade of the catalogue (core/catalog/): one mesh for the skin and one InstancedMesh per
// layer of pieces. Shapes are rebuilt only when the stadium, the design or the size change; a new
// color only recolors them. Per frame only the night glow changes.

import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DoubleSide,
  type InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  type MeshPhongMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three'
import { buildCatalogFacade, facadePalette } from '../core/catalog/buildFacade'
import type { LayerPieces } from '../core/catalog/pieces'
import { colorRamp, paintPicture } from '../core/catalog/paintPicture'
import { pieceShape } from '../core/catalog/shapes'
import { type Palette, toneHex } from '../core/catalog/tones'
import type { FacadeLayer, FacadeSkinLook, PieceShape } from '../core/catalog/types'
import { useStadiumStore } from '../store/useStadiumStore'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'

const PICTURE_SIZE = 512
/** How bright a design with glow 1 gets at night. */
const GLOW = 0.9

const geometries = new Map<PieceShape, BufferGeometry>()
function shapeGeometry(shape: PieceShape): BufferGeometry {
  let geometry = geometries.get(shape)
  if (!geometry) geometries.set(shape, (geometry = toBufferGeometry(pieceShape(shape))))
  return geometry
}

function pictureTexture(data: Uint8Array, stretch: boolean): DataTexture {
  const texture = new DataTexture(new Uint8Array(data), PICTURE_SIZE, PICTURE_SIZE, RGBAFormat)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = stretch ? ClampToEdgeWrapping : RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** A folded skin glows more where it leans up and less where it leans down, or the folds would vanish at night. */
const foldedGlow: MeshPhongMaterial['onBeforeCompile'] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n  vec3 fold = inverseTransformDirection( normal, viewMatrix );\n  totalEmissiveRadiance *= clamp( 0.55 + 1.6 * fold.y + 0.35 * ( fold.x + fold.z ), 0.15, 1.3 );',
  )
}
const plainGlow: MeshPhongMaterial['onBeforeCompile'] = () => {}

function Skin({ geometry, look, palette }: { geometry: BufferGeometry; look: FacadeSkinLook; palette: Palette }) {
  const material = useRef<MeshPhongMaterial>(null)
  const { paint } = look
  const textures = useMemo(() => {
    if (!paint) return null
    const picture = paintPicture({ ...look, paint }, palette, PICTURE_SIZE)
    return { color: pictureTexture(picture.color, !!paint.stretch), light: look.glow ? pictureTexture(picture.light, !!paint.stretch) : null }
  }, [look, paint, palette])
  useEffect(
    () => () => {
      textures?.color.dispose()
      textures?.light?.dispose()
    },
    [textures],
  )
  useFrame(() => {
    if (material.current) material.current.emissiveIntensity = GLOW * (look.glow ?? 0) * nightAmount.current
  })
  const color = toneHex(look.color, palette)
  const glass = look.finish === 'glass'
  return (
    <mesh geometry={geometry}>
      <meshPhongMaterial
        key={`${look.finish}${textures ? 'map' : ''}${textures?.light ? 'light' : ''}${look.relief ? 'folds' : ''}`}
        onBeforeCompile={look.relief ? foldedGlow : plainGlow}
        customProgramCacheKey={() => (look.relief ? 'folds' : 'plain')}
        ref={material}
        color={textures ? '#ffffff' : color}
        map={textures?.color ?? null}
        emissive={textures?.light ? '#ffffff' : color}
        emissiveMap={textures?.light ?? null}
        emissiveIntensity={0}
        specular={look.finish === 'satin' ? '#8a8f96' : glass ? '#ffffff' : '#000000'}
        shininess={look.finish === 'satin' ? 35 : 90}
        side={DoubleSide}
        transparent={glass}
        opacity={glass ? 0.6 : 1}
        depthWrite={!glass}
      />
    </mesh>
  )
}

/** The glow of every piece has its own color: the emissive light is multiplied by the instance color. */
function pieceMaterial(layer: FacadeLayer): MeshLambertMaterial {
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

function Pieces({ layer, pieces, palette }: { layer: FacadeLayer; pieces: LayerPieces; palette: Palette }) {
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

export default function CatalogFacade() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const { style, design, profile, size } = facade ?? {}

  // Not the colors: they do not change the shapes.
  const built = useMemo(
    () => (style === 'catalog' ? buildCatalogFacade({ tiers, field, layout, roof, facade: { style, design, profile, size } }) : null),
    [tiers, field, layout, roof, style, design, profile, size],
  )
  const skin = useMemo(() => {
    if (!built) return null
    const geometry = toBufferGeometry(built.skin)
    geometry.setAttribute('uv', new BufferAttribute(built.skin.uvs, 2))
    return geometry
  }, [built])
  useEffect(() => () => skin?.dispose(), [skin])
  const palette = useMemo(() => (built ? facadePalette(built.design, facade, colors) : null), [built, facade, colors])

  if (!built || !skin || !palette) return null
  return (
    <group>
      <Skin geometry={skin} look={built.design.skin} palette={palette} />
      {built.layers.map(({ layer, pieces }, i) => (
        <Pieces key={`${built.design.id}${i}`} layer={layer} pieces={pieces} palette={palette} />
      ))}
    </group>
  )
}
