// Trees with branches and leaves (phase 34, step 3): the city's and the ones around the stadium.
// Each species is one InstancedMesh of detailed trees (near the stadium) and one of simple trees
// (farther away), all with one shared material (treeGeometry.ts). It only draws.

import { useMemo } from 'react'
import type { LandscapePiece } from '../core/landscape'
import { TREE_SPECIES, TREE_SPECIES_LIST, type TreePlacement, type TreeSpecies } from '../core/treeShape'
import { Pieces } from './InstancedPieces'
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

/** A tree as a piece: the shape is at height 1 with its crown at crownRatio, so it is stretched to the tree's size. */
const piece = (t: TreePlacement, base: number): LandscapePiece => {
  const across = t.crown / TREE_SPECIES[t.species].crownRatio
  return { x: t.x, y: base, z: t.z, width: across, height: t.height, depth: across, angle: t.angle, color: t.tint }
}

export default function Trees({ trees, base = 0 }: { trees: readonly TreePlacement[]; base?: number }) {
  const parts = treeParts()
  const groups = useMemo(
    () =>
      TREE_SPECIES_LIST.map((species) => ({
        species,
        detailed: trees.filter((t) => t.species === species && t.detailed).map((t) => piece(t, base)),
        simple: trees.filter((t) => t.species === species && !t.detailed).map((t) => piece(t, base)),
      })),
    [trees, base],
  )
  return (
    <group name="trees">
      {groups.map((g) => (
        <group key={g.species}>
          <Pieces pieces={g.detailed} geometry={parts.detailed[g.species]} material={parts.material} />
          <Pieces pieces={g.simple} geometry={parts.simple[g.species]} material={parts.material} />
        </group>
      ))}
    </group>
  )
}
