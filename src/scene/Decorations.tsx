// Decorative themes (core/decorations.ts gives the shapes): the geometric screen (skin with a
// cut-out texture), the tent crown (two meshes, white and club color) or the dune band (one mesh
// with sand colors per vertex). Recomputed only when the stadium changes.

import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three'
import { buildDuneBand, buildGeometricScreen, buildTentCrown } from '../core/decorations'
import { useStadiumStore } from '../store/useStadiumStore'
import { geometricTexture } from './facadeTextures'

function geometryOf(positions: Float32Array, normals: Float32Array, extra?: { name: string; array: Float32Array; size: number }): BufferGeometry | null {
  if (positions.length === 0) return null
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  if (extra) geometry.setAttribute(extra.name, new BufferAttribute(extra.array, extra.size))
  geometry.computeBoundingSphere()
  return geometry
}

export default function Decorations() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const decoration = useStadiumStore((state) => state.spec.decoration)
  const facade = useStadiumStore((state) => state.spec.facade)
  const site = useStadiumStore((state) => state.spec.site)
  const colors = useStadiumStore((state) => state.spec.meta.colors)

  const geometries = useMemo(() => {
    const spec = { tiers, field, layout, roof, decoration, facade, site }
    const screen = buildGeometricScreen(spec)
    const tent = buildTentCrown(spec)
    const dune = buildDuneBand(spec)
    return {
      screen: geometryOf(screen.positions, screen.normals, { name: 'uv', array: screen.uvs, size: 2 }),
      tentLight: geometryOf(tent.light.positions, tent.light.normals),
      tentColored: geometryOf(tent.colored.positions, tent.colored.normals),
      dune: geometryOf(dune.positions, dune.normals, { name: 'color', array: dune.colors, size: 3 }),
    }
  }, [tiers, field, layout, roof, decoration, facade, site])
  useEffect(() => () => Object.values(geometries).forEach((geometry) => geometry?.dispose()), [geometries])

  const pattern = useMemo(() => geometricTexture(), [])
  useEffect(() => () => pattern.dispose(), [pattern])

  return (
    <group>
      {geometries.screen && (
        <mesh geometry={geometries.screen}>
          <meshLambertMaterial map={pattern} color={colors.secondary} alphaTest={0.5} side={DoubleSide} />
        </mesh>
      )}
      {geometries.tentLight && (
        <mesh geometry={geometries.tentLight}>
          <meshLambertMaterial color="#f4f4f0" side={DoubleSide} />
        </mesh>
      )}
      {geometries.tentColored && (
        <mesh geometry={geometries.tentColored}>
          <meshLambertMaterial color={colors.primary} side={DoubleSide} />
        </mesh>
      )}
      {geometries.dune && (
        <mesh geometry={geometries.dune}>
          <meshLambertMaterial vertexColors side={DoubleSide} />
        </mesh>
      )}
    </group>
  )
}
