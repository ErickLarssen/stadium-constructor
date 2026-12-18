// Ambient occlusion and bloom in photo mode (phase 38, step 3), with "Acabamento realista" on. Made
// with three's own post-processing (EffectComposer, GTAOPass, UnrealBloomPass, OutputPass): no new
// dependency. While mounted, this component draws every frame itself (useFrame priority 1 stops the
// normal drawing). Settings and when the occlusion runs: core/photoFinish.ts.
//
// The occlusion draws the scene once more, so it waits for the camera to stop, is worked out then and
// reused (occlusionStep), and is always fresh in the saved photo. Transparent things (glass, light cones, nets) and the sky are left out
// of it, so they cast no dark.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { type Camera, Matrix4, Mesh, type Material, type Scene, Vector2, type WebGLRenderer } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { environmentTime } from '../core/materials'
import { bloomLook, OCCLUSION, occlusionScale, occlusionStep } from '../core/photoFinish'
import { usePhotoStore } from '../store/usePhotoStore'
import { useViewStore } from '../store/useViewStore'
import { photoEffectsState } from './photoEffectsState'

const seeThrough = (material: Material | Material[]) => (Array.isArray(material) ? material : [material]).some((m) => m.transparent)

/** The private steps of GTAOPass: hiding objects from its normal and depth picture, and its drawing steps. */
interface Internals {
  _overrideVisibility: () => void
  _visibilityCache: { visible: boolean }[]
  _renderGBuffer: boolean
  _renderPass: (renderer: WebGLRenderer, material: Material, ...rest: unknown[]) => void
}

interface Passes {
  composer: EffectComposer
  occlusion: GTAOPass
  /** Sets the occlusion for the next frame: off, worked out, or the last result reused. */
  setOcclusion: (step: 'off' | 'compute' | 'reuse') => void
  bloom: UnrealBloomPass
  output: OutputPass
  edges: FXAAPass
}

function makePasses(gl: WebGLRenderer, scene: Scene, camera: Camera): Passes {
  const composer = new EffectComposer(gl)
  const occlusion = new GTAOPass(scene, camera)
  occlusion.updateGtaoMaterial({
    radius: OCCLUSION.radius,
    thickness: OCCLUSION.thickness,
    distanceExponent: OCCLUSION.distanceExponent,
    samples: OCCLUSION.samples,
  })
  occlusion.blendIntensity = OCCLUSION.intensity
  // Besides points and lines (left out by GTAOPass itself): transparent meshes and the sky.
  const hidden = occlusion as unknown as Internals
  const base = hidden._overrideVisibility.bind(occlusion)
  hidden._overrideVisibility = () => {
    base()
    scene.traverse((object) => {
      if (!object.visible) return
      // userData.noShadow: the sky and the far landscape (PhotoShadows leaves them out too).
      if ((object instanceof Mesh && seeThrough(object.material)) || object.userData.noShadow === true) {
        object.visible = false
        hidden._visibilityCache.push(object)
      }
    })
  }
  // Reusing: skip the normal picture, the occlusion and its smoothing; only the blend over the frame runs.
  let reuse = false
  const drawStep = hidden._renderPass.bind(occlusion)
  hidden._renderPass = (renderer, material, ...rest) => {
    if (reuse && (material === occlusion.gtaoMaterial || material === occlusion.pdMaterial)) return
    drawStep(renderer, material, ...rest)
  }
  const setOcclusion = (step: 'off' | 'compute' | 'reuse') => {
    occlusion.enabled = step !== 'off'
    reuse = step === 'reuse'
    hidden._renderGBuffer = !reuse
  }
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0, 0, 1)
  const output = new OutputPass()
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(occlusion)
  composer.addPass(bloom)
  composer.addPass(output)
  // Smooth edges: the canvas smooths them itself, but the effects draw into their own picture first,
  // where that is lost; FXAA smooths them again (one cheap pass; 4 samples per pixel cost a third of the fps).
  const edges = new FXAAPass()
  composer.addPass(edges)
  return { composer, occlusion, setOcclusion, bloom, output, edges }
}

function Effects() {
  const { gl, scene, camera, size } = useThree()
  const quality = useViewStore((state) => state.quality)
  const night = useViewStore((state) => state.night)
  const sunset = usePhotoStore((state) => state.sunset)
  const time = environmentTime(night, sunset)
  // Made after mounting and kept in a ref: the passes change every frame (sizes, what is on).
  const passes = useRef<Passes | null>(null)
  // How many frames the camera has stayed in the same place.
  const still = useRef(0)
  const last = useRef(new Matrix4())
  // What the passes were last set to: [width, height, ratio, quality, time].
  const setFor = useRef('')

  useEffect(() => {
    const made = makePasses(gl, scene, camera)
    passes.current = made
    setFor.current = ''
    photoEffectsState.render = () => {
      made.setOcclusion(occlusionStep(0, true))
      made.composer.render()
    }
    return () => {
      photoEffectsState.render = null
      passes.current = null
      made.occlusion.dispose()
      made.bloom.dispose()
      made.output.dispose()
      made.edges.dispose()
      made.composer.dispose()
    }
  }, [gl, scene, camera])

  useFrame((_, delta) => {
    const p = passes.current
    if (!p) return
    // Size (the whole canvas; the occlusion with fewer pixels below high quality) and the glow of the hour.
    const ratio = gl.getPixelRatio()
    const now = [size.width, size.height, ratio, quality, time].join()
    if (setFor.current !== now) {
      setFor.current = now
      p.composer.setPixelRatio(ratio)
      p.composer.setSize(size.width, size.height)
      const scale = occlusionScale(quality)
      p.occlusion.setSize(Math.round(size.width * ratio * scale), Math.round(size.height * ratio * scale))
      const look = bloomLook(time)
      p.bloom.strength = look.strength
      p.bloom.radius = look.radius
      p.bloom.threshold = look.threshold
      p.bloom.enabled = look.strength > 0
    }
    const moved = !last.current.equals(camera.matrixWorld)
    last.current.copy(camera.matrixWorld)
    still.current = moved ? 0 : still.current + 1
    p.setOcclusion(occlusionStep(still.current, false))
    p.composer.render(delta)
  }, 1)

  return null
}

export default function PhotoEffects() {
  const photo = usePhotoStore((state) => state.active)
  const finish = usePhotoStore((state) => state.finish)
  return photo && finish ? <Effects /> : null
}
