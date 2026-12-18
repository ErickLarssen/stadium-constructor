// Draws the roof: one piece over each side and corner that has stands.
// The roof surface uses the roof color and material (opaque or translucent); the back wall
// under it uses the club primary color; the steel frame (membrane ribs) is steel grey.
// It only draws: where each piece goes and its triangles come from core/roofGeometry.ts.
// The exposed structure (trusses or masts, core/roofStructure.ts) is one shape per piece, repeated with an InstancedMesh.
// Geometry is rebuilt only when the tiers, the field, the coverage (general or per section), the style, the structure, the shape or the points of the roof change
// (changing only the color does not rebuild it), and old geometry is disposed.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { type BufferGeometry, type InstancedMesh, BufferAttribute } from 'three'
import { roofLook, roofPalette } from '../core/catalog/roofs'
import { buildRoofStructure } from '../core/roofStructure'
import { toneHex } from '../core/catalog/tones'
import { buildSectionRoofParts, stadiumRoofSpans } from '../core/roofGeometry'
import { localWarp, roofWarp } from '../core/roofShape'
import { resolvePlanLayout, sectionPlan } from '../core/sectionPlan'
import { sectionTransform } from '../core/standGeometry'
import { resolveTiers } from '../core/tierLayout'
import { useStadiumStore } from '../store/useStadiumStore'
import { CatalogRoofEdge, CatalogRoofPieces, CatalogRoofSurface } from './CatalogRoof'
import { CORRUGATION } from './roofTexture'
import { toBufferGeometry } from './toBufferGeometry'
import SurfaceMaterial from './SurfaceMaterial'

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
      <SurfaceMaterial surface="steel" color={STEEL_COLOR} />
    </instancedMesh>
  )
}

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
  const designId = useStadiumStore((state) => state.spec.roof.design)
  const main = useStadiumStore((state) => state.spec.roof.main)
  const accent = useStadiumStore((state) => state.spec.roof.accent)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const wallColor = colors.primary
  // The style of the roof, or its design of the catalogue (phase 30).
  const look = roofLook({ style, design: designId })
  const design = typeof look === 'string' ? null : look
  const palette = useMemo(() => (design ? roofPalette(design, { main, accent }, colors) : null), [design, main, accent, colors])

  const pieces = useMemo(() => {
    const resolved = resolveTiers(tiers)
    const layout = resolvePlanLayout({ layout: layoutSpec, tiers, field })
    // The shape of the roof by points (phase 30), or null for the plain roof.
    const warp = roofWarp({ tiers, field, layout: layoutSpec, roof: { points, style, design: designId } })
    return stadiumRoofSpans(resolved, { coverage, sectionCoverage, reach }, layout).map(({ placement, span }) => {
      const data = buildSectionRoofParts(placement, span, field, layout, look, warp)
      return {
        placement,
        slab: withUVs(toBufferGeometry(data.slab), data.slabUVs),
        tones: data.tones,
        edge: data.edge && data.edge.positions.length > 0 ? toBufferGeometry(data.edge) : null,
        backWall: toBufferGeometry(data.backWall),
        frame: data.frame.positions.length > 0 ? toBufferGeometry(data.frame) : null,
        structure: structureKind
          ? (() => {
              const parts = buildRoofStructure(structureKind, span, sectionPlan(placement, layout, field).path, look, warp ? localWarp(warp.over(span).move, placement, field) : undefined)
              return { geometry: toBufferGeometry(parts.unit), matrices: parts.matrices }
            })()
          : null,
        transform: sectionTransform(placement, field),
      }
    })
  }, [tiers, field, coverage, sectionCoverage, layoutSpec, style, designId, look, structureKind, reach, points])

  // Free the old geometries from GPU memory when they are replaced or removed.
  useEffect(
    () => () =>
      pieces.forEach((piece) => {
        piece.slab.dispose()
        piece.edge?.dispose()
        piece.backWall.dispose()
        piece.frame?.dispose()
        piece.structure?.geometry.dispose()
      }),
    [pieces],
  )

  return (
    <group>
      {design && palette && <CatalogRoofPieces palette={palette} />}
      {pieces.map(({ placement, slab, tones, edge, backWall, frame, structure, transform }) => (
        <group
          key={placement.kind === 'side' ? placement.side : placement.corner}
          position={transform.position}
          rotation={[0, transform.rotationY, 0]}
        >
          {design && palette && tones && <CatalogRoofSurface geometry={slab} tones={tones} design={design} palette={palette} />}
          {design?.edge && palette && edge && <CatalogRoofEdge geometry={edge} edge={design.edge} palette={palette} />}
          {/* Translucent: see-through, drawn after the solid parts (depthWrite off). */}
          {!design && (
          <mesh geometry={slab} renderOrder={translucent ? 1 : 0}>
            <SurfaceMaterial
              key={`${translucent ? 'translucent' : 'opaque'}:${style === 'metal'}`}
              surface={style === 'metal' ? 'steel' : 'membrane'}
              color={color}
              map={style === 'metal' ? CORRUGATION : null}
              transparent={translucent}
              opacity={translucent ? 0.5 : 1}
              depthWrite={!translucent}
            />
          </mesh>
          )}
          {frame && (
            <mesh geometry={frame}>
              <SurfaceMaterial surface="steel" color={design?.frame && palette ? toneHex(design.frame.color, palette) : STEEL_COLOR} />
            </mesh>
          )}
          {structure && <StructureInstances geometry={structure.geometry} matrices={structure.matrices} />}
          <mesh geometry={backWall}>
            <SurfaceMaterial surface="concrete" color={wallColor} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
