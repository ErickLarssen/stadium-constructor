// Draws the roof: one piece over each side and corner that has stands.
// The roof surface uses the roof color and material (opaque or translucent); the back wall
// under it uses the club primary color; the steel frame (membrane ribs) is steel grey.
// It only draws: where each piece goes and its triangles come from core/roofGeometry.ts.
// The exposed structure (trusses or masts, core/roofStructure.ts) is one shape per piece, repeated with an InstancedMesh.
// Geometry is rebuilt only when the tiers, the field, the coverage (general or per section), the style, the structure, the shape or the points of the roof change
// (changing only the color does not rebuild it), and old geometry is disposed.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { type BufferGeometry, type InstancedMesh, BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three'
import { buildRoofStructure } from '../core/roofStructure'
import { buildSectionRoofParts, stadiumRoofSpans } from '../core/roofGeometry'
import { localWarp, roofWarp } from '../core/roofShape'
import { resolvePlanLayout, sectionPlan } from '../core/sectionPlan'
import { sectionTransform } from '../core/standGeometry'
import { resolveTiers } from '../core/tierLayout'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

const STEEL_COLOR = '#8a8f96'

/** The trusses (or masts) of one roof piece: one shape repeated, one InstancedMesh (one draw call). */
function StructureInstances({ geometry, matrices }: { geometry: BufferGeometry; matrices: Float32Array }) {
  const count = matrices.length / 16
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  return (
    // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
    <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]}>
      <meshLambertMaterial color={STEEL_COLOR} />
    </instancedMesh>
  )
}

/**
 * The corrugated look of the metal roof: a row of light and shade that repeats every rib
 * (METAL_RIB_PERIOD), multiplied with the roof color. Painted, not modeled: no extra triangles.
 * Far away, the mipmaps blend it into an even, slightly darker color (no flicker).
 */
const CORRUGATION = (() => {
  const width = 32
  const data = new Uint8Array(width * 4)
  for (let i = 0; i < width; i++) {
    // Trapezoid sheet: flat top, a slope in shade, a groove, a slope in light.
    const t = i / width
    const shade = t < 0.45 ? 1 : t < 0.6 ? 0.78 : t < 0.8 ? 0.86 : 0.95
    const value = Math.round(255 * shade)
    data.set([value, value, value, 255], i * 4)
  }
  const texture = new DataTexture(data, width, 1, RGBAFormat)
  texture.wrapS = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
})()

/** Adds texture coordinates to a geometry (when there are any). */
function withUVs(geometry: BufferGeometry, uvs: Float32Array | undefined): BufferGeometry {
  if (uvs) geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
  return geometry
}

export default function Roof() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const coverage = useStadiumStore((state) => state.spec.roof.coverage)
  const sectionCoverage = useStadiumStore((state) => state.spec.roof.sectionCoverage)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const color = useStadiumStore((state) => state.spec.roof.color)
  const style = useStadiumStore((state) => state.spec.roof.style)
  const translucent = useStadiumStore((state) => state.spec.roof.material === 'translucent')
  const structureKind = useStadiumStore((state) => state.spec.roof.structure)
  const reach = useStadiumStore((state) => state.spec.roof.reach)
  const points = useStadiumStore((state) => state.spec.roof.points)
  const wallColor = useStadiumStore((state) => state.spec.meta.colors.primary)

  const pieces = useMemo(() => {
    const resolved = resolveTiers(tiers)
    const layout = resolvePlanLayout({ layout: layoutSpec, tiers, field })
    // The shape of the roof by points (phase 30), or null for the plain roof.
    const warp = roofWarp({ tiers, field, layout: layoutSpec, roof: { points } })
    return stadiumRoofSpans(resolved, { coverage, sectionCoverage, reach }, layout).map(({ placement, span }) => {
      const data = buildSectionRoofParts(placement, span, field, layout, style, warp)
      return {
        placement,
        slab: withUVs(toBufferGeometry(data.slab), data.slabUVs),
        backWall: toBufferGeometry(data.backWall),
        frame: data.frame.positions.length > 0 ? toBufferGeometry(data.frame) : null,
        structure: structureKind
          ? (() => {
              const parts = buildRoofStructure(structureKind, span, sectionPlan(placement, layout, field).path, style, warp ? localWarp(warp.over(span).move, placement, field) : undefined)
              return { geometry: toBufferGeometry(parts.unit), matrices: parts.matrices }
            })()
          : null,
        transform: sectionTransform(placement, field),
      }
    })
  }, [tiers, field, coverage, sectionCoverage, layoutSpec, style, structureKind, reach, points])

  // Free the old geometries from GPU memory when they are replaced or removed.
  useEffect(
    () => () =>
      pieces.forEach((piece) => {
        piece.slab.dispose()
        piece.backWall.dispose()
        piece.frame?.dispose()
        piece.structure?.geometry.dispose()
      }),
    [pieces],
  )

  return (
    <group>
      {pieces.map(({ placement, slab, backWall, frame, structure, transform }) => (
        <group
          key={placement.kind === 'side' ? placement.side : placement.corner}
          position={transform.position}
          rotation={[0, transform.rotationY, 0]}
        >
          {/* Translucent: see-through, drawn after the solid parts (depthWrite off). */}
          <mesh geometry={slab} renderOrder={translucent ? 1 : 0}>
            <meshLambertMaterial
              key={`${translucent ? 'translucent' : 'opaque'}:${style === 'metal'}`}
              color={color}
              map={style === 'metal' ? CORRUGATION : null}
              transparent={translucent}
              opacity={translucent ? 0.5 : 1}
              depthWrite={!translucent}
            />
          </mesh>
          {frame && (
            <mesh geometry={frame}>
              <meshLambertMaterial color={STEEL_COLOR} />
            </mesh>
          )}
          {structure && <StructureInstances geometry={structure.geometry} matrices={structure.matrices} />}
          <mesh geometry={backWall}>
            <meshLambertMaterial color={wallColor} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
