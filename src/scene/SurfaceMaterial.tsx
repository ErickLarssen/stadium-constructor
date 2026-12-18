// The material of a surface (phase 38, step 2). In the editor it is the plain Lambert material it
// always was (light and fast); in photo mode it becomes a realistic one (meshStandardMaterial, or
// meshPhysicalMaterial for car paint with its clear varnish), with the roughness and metalness of
// core/materials.ts and, for concrete, asphalt and membrane, the small detail texture made by code.
//
// The detail texture needs no texture coordinates: the shader takes it from the world position, seen
// from the side the surface faces most (x, y or z), so it works on every generated geometry and on
// instanced meshes, and keeps the same size in meters everywhere.

import type { ThreeElements } from '@react-three/fiber'
import { useMemo } from 'react'
import { DataTexture, LinearMipmapLinearFilter, type Material, RepeatWrapping, RGBAFormat } from 'three'
import {
  DETAIL_TILE_METERS,
  detailColorPixels,
  detailRoughnessPixels,
  detailTexture,
  SURFACES,
  type SurfaceKind,
} from '../core/materials'
import { usePhotoStore } from '../store/usePhotoStore'
import { usePhotoEnvironment } from './photoEnvironmentState'

/** One texture per surface kind (made the first time it is needed, kept while the page is open: 256 KB each). */
const detailMaps = new Map<SurfaceKind, DataTexture>()

/** Red: how much lighter or darker the color is; green: the roughness itself (core/materials.ts). */
function detailMap(surface: SurfaceKind): DataTexture | null {
  const look = SURFACES[surface]
  if (!look.detail) return null
  let map = detailMaps.get(surface)
  if (!map) {
    const detail = detailTexture(look.detail)
    const color = detailColorPixels(detail, look.detailStrength)
    const rough = detailRoughnessPixels(detail, look.roughness)
    for (let i = 1; i < color.length; i += 4) color[i] = rough[i]
    const size = Math.sqrt(detail.length)
    map = new DataTexture(color, size, size, RGBAFormat)
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.minFilter = LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    map.needsUpdate = true
    detailMaps.set(surface, map)
  }
  return map
}

/** Adds the detail texture, taken from the world position, to a standard material's shader. */
function detailShader(surface: SurfaceKind): Material['onBeforeCompile'] | undefined {
  const map = detailMap(surface)
  const look = SURFACES[surface]
  if (!map || !look.detail) return undefined
  const uniforms = {
    uDetail: { value: map },
    uDetailScale: { value: 1 / DETAIL_TILE_METERS[look.detail] },
    // The color pixels average 1 - strength/2 (core/materials.ts): dividing keeps the mean color.
    uDetailMean: { value: 1 - look.detailStrength / 2 },
  }
  return (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDWorld;\nvarying vec3 vDNormal;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 dModel = modelMatrix * instanceMatrix;
        #else
          mat4 dModel = modelMatrix;
        #endif
        vDWorld = (dModel * vec4(transformed, 1.0)).xyz;
        vDNormal = normalize(mat3(dModel) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDWorld;
        varying vec3 vDNormal;
        uniform sampler2D uDetail;
        uniform float uDetailScale;
        uniform float uDetailMean;
        vec2 dSample() {
          vec3 w = abs(vDNormal) + 0.0001;
          w /= w.x + w.y + w.z;
          vec3 p = vDWorld * uDetailScale;
          return texture2D(uDetail, p.zy).rg * w.x + texture2D(uDetail, p.xz).rg * w.y + texture2D(uDetail, p.xy).rg * w.z;
        }`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 dValue = dSample();\ndiffuseColor.rgb *= dValue.r / uDetailMean;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = dValue.g;')
  }
}

type LambertProps = ThreeElements['meshLambertMaterial']
type StandardProps = ThreeElements['meshStandardMaterial']

/**
 * A Lambert material in the editor, a realistic one in photo mode. Takes the same props as
 * meshLambertMaterial (color, map, transparent, emissive...) plus the kind of surface.
 */
export default function SurfaceMaterial({ surface, ...props }: LambertProps & { surface: SurfaceKind }) {
  // Realistic only in photo mode with "Acabamento realista" on (step 3).
  const photo = usePhotoStore((state) => state.active && state.finish)
  const environment = usePhotoEnvironment()
  const look = SURFACES[surface]
  // A surface with its own picture (map) keeps it: the detail texture is only for plain surfaces.
  const ownMap = props.map != null
  const onBeforeCompile = useMemo(() => (ownMap ? undefined : detailShader(surface)), [surface, ownMap])
  if (!photo) return <meshLambertMaterial {...props} />
  const standard = props as unknown as StandardProps
  const key = `${surface}:${ownMap}`
  if (look.clearcoat > 0) {
    return (
      <meshPhysicalMaterial
        key={key}
        {...(standard as ThreeElements['meshPhysicalMaterial'])}
        roughness={look.roughness}
        metalness={look.metalness}
        envMap={environment.map}
        envMapIntensity={look.reflection * environment.intensity}
        clearcoat={look.clearcoat}
        // The varnish itself is glossy (a look).
        clearcoatRoughness={0.08}
      />
    )
  }
  return (
    <meshStandardMaterial
      key={key}
      {...standard}
      // With the detail texture, the roughness comes from it (the map value is used as is).
      roughness={onBeforeCompile ? 1 : look.roughness}
      metalness={look.metalness}
      envMap={environment.map}
      envMapIntensity={look.reflection * environment.intensity}
      onBeforeCompile={onBeforeCompile}
      customProgramCacheKey={onBeforeCompile ? () => `detail:${surface}` : undefined}
    />
  )
}
