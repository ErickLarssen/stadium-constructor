// The light of the scene by day and at night (phase 16). core/dayNight.ts says how bright and
// what color for each moment; here the lights follow it frame by frame during the change (about
// a second), and stop changing once day or night is reached.

import { Sky, Stars } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { type AmbientLight, Color, type DirectionalLight, Fog, type Group } from 'three'
import { mixColor, NIGHT, sceneLight, stepAmount, SUN_POSITION } from '../core/dayNight'
import { environmentLook, FOG_FAR, FOG_NEAR } from '../core/surroundings'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { nightAmount } from './nightAmount'

export default function SceneLighting() {
  const night = useViewStore((state) => state.night)
  const floodlit = useStadiumStore((state) => state.spec.lighting?.floodlights !== undefined)
  // The tone of the day sky comes from the environment (phase 20).
  const surroundings = useStadiumStore((state) => state.spec.surroundings)
  const look = environmentLook({ surroundings })
  const skyLook = look.sky
  const fog = look.fog
  const ambient = useRef<AmbientLight>(null)
  const sun = useRef<DirectionalLight>(null)
  const sky = useRef<Group>(null)
  const stars = useRef<Group>(null)
  // 0 = day, 1 = night; -1 forces the first frame to set everything (and a change of floodlights).
  const amount = useRef(-1)
  const lit = useRef(floodlit)

  useFrame(({ scene }, delta) => {
    // Haze far away (phase 20): only with surroundings; it goes dark with the night.
    if (fog === null) scene.fog = null
    else {
      if (!(scene.fog instanceof Fog)) scene.fog = new Fog(fog, FOG_NEAR, FOG_FAR)
      scene.fog.color.set(mixColor(fog, NIGHT.background, Math.max(0, amount.current)))
    }
    const from = lit.current === floodlit ? amount.current : -1
    lit.current = floodlit
    const next = from < 0 ? (night ? 1 : 0) : stepAmount(from, night, delta)
    if (next === from) return
    amount.current = next
    nightAmount.current = next
    const light = sceneLight(next, floodlit)
    if (ambient.current) {
      ambient.current.intensity = light.ambientIntensity
      ambient.current.color.set(light.ambientColor)
    }
    if (sun.current) {
      sun.current.intensity = light.sunIntensity
      sun.current.color.set(light.sunColor)
      sun.current.position.set(...light.sunPosition)
    }
    if (sky.current) sky.current.visible = light.sky
    if (stars.current) stars.current.visible = !light.sky
    if (scene.background instanceof Color) scene.background.set(light.background)
    else scene.background = new Color(light.background)
  })

  return (
    <>
      <group ref={sky}>
        <Sky
          sunPosition={SUN_POSITION}
          distance={10000}
          turbidity={skyLook.turbidity}
          rayleigh={skyLook.rayleigh}
          mieCoefficient={skyLook.mieCoefficient}
        />
      </group>
      <group ref={stars} visible={false}>
        <Stars radius={3000} depth={500} count={4000} factor={120} saturation={0} fade speed={0} />
      </group>
      <ambientLight ref={ambient} intensity={0.6} />
      <directionalLight ref={sun} position={SUN_POSITION} intensity={1.6} />
    </>
  )
}
