// Highlights in the scene the tier or section of the feasibility message the user clicked
// (phase 23, step 2): the same concrete as the stand, in translucent orange, pulsing gently.
// The geometry exists only while something is highlighted, and is disposed when it goes away.
// Hidden in photo mode.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { DoubleSide, MeshBasicMaterial } from 'three'
import { isSectionBuilt, resolvePlanLayout } from '../core/sectionPlan'
import { buildSectionGeometry, sectionTransform } from '../core/standGeometry'
import { resolveTiers, tierAt } from '../core/tierLayout'
import { useFeasibilityStore } from '../store/useFeasibilityStore'
import { usePhotoStore } from '../store/usePhotoStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { toBufferGeometry } from './toBufferGeometry'

const HIGHLIGHT_COLOR = '#ff8a1f'
/** Opacity goes between these two values, one pulse every ~1.3 s. */
const OPACITY_MIN = 0.2
const OPACITY_MAX = 0.45
const PULSE_SPEED = 4.8

/** One material for every highlighted piece. Made once, it lives as long as the page (like the seat models). */
const material = new MeshBasicMaterial({
  color: HIGHLIGHT_COLOR,
  transparent: true,
  // Drawn over everything (seats, roof), like an x-ray: the seats would hide a highlight on the concrete.
  depthTest: false,
  depthWrite: false,
  side: DoubleSide,
})

export default function FeasibilityHighlight() {
  const highlight = useFeasibilityStore((state) => state.highlight)
  const photo = usePhotoStore((state) => state.active)
  const spec = useStadiumStore((state) => state.spec)

  const target = photo ? null : (highlight?.target ?? null)
  const pieces = useMemo(() => {
    if (!target) return []
    const tier = resolveTiers(spec.tiers).find((t) => t.id === target.tierId)
    if (!tier) return []
    const layout = resolvePlanLayout(spec)
    const key = (p: NonNullable<typeof target.placement>) => JSON.stringify(p)
    return tier.sections
      .filter((section) => isSectionBuilt(section, layout))
      .filter((section) => !target.placement || key(section.placement) === key(target.placement))
      .map((section) => ({
        id: section.id,
        transform: sectionTransform(section.placement, spec.field),
        geometry: toBufferGeometry(buildSectionGeometry(section.placement, tierAt(tier, section.placement), spec.field, layout)),
      }))
  }, [target, spec])

  // Free the old geometry when the highlight changes or goes away.
  useEffect(() => () => pieces.forEach((piece) => piece.geometry.dispose()), [pieces])

  useFrame(({ clock }) => {
    if (pieces.length === 0) return
    const wave = (Math.sin(clock.elapsedTime * PULSE_SPEED) + 1) / 2
    material.opacity = OPACITY_MIN + (OPACITY_MAX - OPACITY_MIN) * wave
  })

  if (pieces.length === 0) return null
  return (
    <group>
      {pieces.map((piece) => (
        <mesh
          key={piece.id}
          geometry={piece.geometry}
          material={material}
          position={piece.transform.position}
          rotation={[0, piece.transform.rotationY, 0]}
          renderOrder={10}
        />
      ))}
    </group>
  )
}
