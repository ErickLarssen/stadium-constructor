// Draws a facade of the catalogue (core/catalog/): one mesh for the skin and one InstancedMesh per
// layer of pieces. Shapes are rebuilt only when the stadium, the design or the size change; a new
// color only recolors them. Per frame only the night glow changes.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferAttribute,
  type BufferGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  type MeshPhongMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three'
import { buildCatalogFacade, facadePalette } from '../core/catalog/buildFacade'
import { paintPicture } from '../core/catalog/paintPicture'
import { type Palette, toneHex } from '../core/catalog/tones'
import type { FacadeSkinLook } from '../core/catalog/types'
import { useStadiumStore } from '../store/useStadiumStore'
import CatalogPieces from './CatalogPieces'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'

const PICTURE_SIZE = 512
/** How bright a design with glow 1 gets at night. */
const GLOW = 0.9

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

export default function CatalogFacade() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  // Over a street (phase 32) the facade starts at the clearance height.
  const site = useStadiumStore((state) => state.spec.site)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const { style, design, profile, size } = facade ?? {}

  // Not the colors: they do not change the shapes.
  const built = useMemo(
    () => (style === 'catalog' ? buildCatalogFacade({ tiers, field, layout, roof, site, facade: { style, design, profile, size } }) : null),
    [tiers, field, layout, roof, site, style, design, profile, size],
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
        <CatalogPieces key={`${built.design.id}${i}`} layer={layer} pieces={pieces} palette={palette} />
      ))}
    </group>
  )
}
