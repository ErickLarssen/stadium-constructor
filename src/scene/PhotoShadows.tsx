// Which objects cast and receive the sun's shadow in photo mode (phase 22, step 4). While the sun
// casts shadows (SceneLighting), every SHADOW_SCAN_FRAMES frames the scene is walked and each
// solid mesh is set to cast and receive them (meshes made later, e.g. a new crowd, are caught on
// the next walk). Left out: transparent materials (glass, nets, translucent roofs let the light
// through) and anything under an object with userData.noShadow (the sky, the far landscape).
// Seats and fans (userData.receiveOnly) only receive: they are too small for their own shadows to
// show, and leaving them out of the shadow picture keeps the crowded stadium fast.
// Outside photo mode no light casts shadows, so these flags cost nothing. Draws nothing.

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { type Material, Mesh, type Object3D } from 'three'
import { sunShadowState } from './sunShadowState'

const SHADOW_SCAN_FRAMES = 30

const solid = (material: Material | Material[]) => (Array.isArray(material) ? material : [material]).every((m) => !m.transparent)

function mark(object: Object3D) {
  if (object.userData.noShadow) return
  if (object instanceof Mesh) {
    object.receiveShadow = true
    object.castShadow = !object.userData.receiveOnly && solid(object.material)
  }
  for (const child of object.children) mark(child)
}

export default function PhotoShadows() {
  const frames = useRef(0)
  useFrame(({ scene }) => {
    if (!sunShadowState.casting) {
      frames.current = 0
      return
    }
    if (frames.current++ % SHADOW_SCAN_FRAMES === 0) mark(scene)
  })
  return null
}
