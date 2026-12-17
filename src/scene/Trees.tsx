// Trees with branches and leaves (phase 34, steps 3 and 4): the city's and the ones around the
// stadium. Each species has two InstancedMeshes, one of detailed trees and one of simple trees,
// all with one shared material (treeGeometry.ts). Which tree goes in which is chosen by its
// distance to the camera (core/treeShape.ts nearTrees), again each time the camera has moved
// TREE_LOD_STEP meters: no React render, only the instance matrices change. It only draws.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import { nearTrees, TREE_LOD_STEP, TREE_SPECIES, TREE_SPECIES_LIST, type TreePlacement, type TreeSpecies } from '../core/treeShape'
import { createTreeMaterial, detailedTreeGeometry, simpleTreeGeometry } from './treeGeometry'

// Built once and kept for the whole page (never disposed): the same few geometries and the material
// serve every tree of every scene.
let shared: { material: ReturnType<typeof createTreeMaterial>; detailed: Record<TreeSpecies, ReturnType<typeof detailedTreeGeometry>>; simple: Record<TreeSpecies, ReturnType<typeof simpleTreeGeometry>> } | null = null
function treeParts() {
  if (!shared) {
    const each = <T,>(make: (s: TreeSpecies) => T) => Object.fromEntries(TREE_SPECIES_LIST.map((s) => [s, make(s)])) as Record<TreeSpecies, T>
    shared = { material: createTreeMaterial(), detailed: each(detailedTreeGeometry), simple: each(simpleTreeGeometry) }
  }
  return shared
}

/** The placement of a tree: the shape is at height 1 with its crown at crownRatio, so it is stretched to the tree's size. */
function treeMatrix(t: TreePlacement, base: number): Matrix4 {
  const across = t.crown / TREE_SPECIES[t.species].crownRatio
  return new Matrix4().compose(new Vector3(t.x, base, t.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t.angle), new Vector3(across, t.height, across))
}

export default function Trees({ trees, base = 0 }: { trees: readonly TreePlacement[]; base?: number }) {
  const parts = treeParts()
  // Per species: its trees, their matrices and tints (worked out once per list of trees).
  const groups = useMemo(
    () =>
      TREE_SPECIES_LIST.map((species) => {
        const list = trees.filter((t) => t.species === species)
        return { species, list, matrices: list.map((t) => treeMatrix(t, base)), colors: list.map((t) => new Color(t.tint)) }
      }).filter((g) => g.list.length > 0),
    [trees, base],
  )
  const meshes = useRef(new Map<string, InstancedMesh>())
  // Where the camera was at the last choice; null = choose again on the next frame.
  const last = useRef<Vector3 | null>(null)
  const keep = (key: string) => (mesh: InstancedMesh | null) => {
    if (mesh) {
      // Empty until the first choice (a new mesh starts with every instance at the origin).
      mesh.count = 0
      meshes.current.set(key, mesh)
    } else meshes.current.delete(key)
    last.current = null
  }

  useFrame(({ camera }) => {
    if (last.current && last.current.distanceTo(camera.position) < TREE_LOD_STEP) return
    last.current = camera.position.clone()
    for (const g of groups) {
      const detailed = meshes.current.get(`${g.species}-detailed`)
      const simple = meshes.current.get(`${g.species}-simple`)
      if (!detailed || !simple) continue
      const near = nearTrees(g.list, camera.position.x, camera.position.y - base, camera.position.z)
      let d = 0
      let s = 0
      near.forEach((isNear, i) => {
        const mesh = isNear ? detailed : simple
        const at = isNear ? d++ : s++
        mesh.setMatrixAt(at, g.matrices[i])
        mesh.setColorAt(at, g.colors[i])
      })
      for (const [mesh, count] of [[detailed, d], [simple, s]] as const) {
        mesh.count = count
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    }
  })

  return (
    <group name="trees">
      {groups.map((g) => (
        <group key={`${g.species}-${g.list.length}`}>
          <instancedMesh ref={keep(`${g.species}-detailed`)} args={[parts.detailed[g.species], parts.material, g.list.length]} />
          <instancedMesh ref={keep(`${g.species}-simple`)} args={[parts.simple[g.species], parts.material, g.list.length]} />
        </group>
      ))}
    </group>
  )
}
