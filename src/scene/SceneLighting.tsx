// The light of the scene by day and at night (phase 16), and at sunset (phase 22, photo mode).
// core/dayNight.ts says how bright and what color for each moment; here the lights follow it frame
// by frame during the change (about a second), and stop changing once the target is reached.

import { Sky, Stars } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import { type AmbientLight, Color, type DirectionalLight, Fog, type Group, type Mesh } from 'three'
import {
  mixColor,
  NIGHT,
  sceneLight,
  stepToward,
  SUN_POSITION,
  SUNSET_DARKNESS,
  SUNSET_FOG,
  SUNSET_SKY,
  timeOfDayTargets,
} from '../core/dayNight'
import { stadiumBounds } from '../core/cameraFraming'
import { SHADOW_MAP_SIZE, shadowFrame, sunCastsShadows } from '../core/photoShadow'
import { environmentLook, FOG_FAR, FOG_NEAR } from '../core/surroundings'
import { usePhotoStore } from '../store/usePhotoStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { nightAmount } from './nightAmount'
import { sunShadowState } from './sunShadowState'
import { createSunsetSkyMaterial, setSunsetSky, SUNSET_DOME_RADIUS } from './sunsetSkyMaterial'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export default function SceneLighting() {
  const night = useViewStore((state) => state.night)
  // Sunset only exists in photo mode.
  const sunset = usePhotoStore((state) => state.active && state.sunset)
  // Shadows of the sun (step 4): only in photo mode, fitted to the stadium.
  const photo = usePhotoStore((state) => state.active)
  const shadowsChosen = usePhotoStore((state) => state.shadows)
  const quality = useViewStore((state) => state.quality)
  const spec = useStadiumStore((state) => state.spec)
  const bounds = useMemo(() => stadiumBounds(spec), [spec])
  const floodlit = useStadiumStore((state) => state.spec.lighting?.floodlights !== undefined)
  // The tone of the day sky comes from the environment (phase 20).
  const surroundings = useStadiumStore((state) => state.spec.surroundings)
  const look = environmentLook({ surroundings })
  const skyLook = look.sky
  const fog = look.fog
  const ambient = useRef<AmbientLight>(null)
  const sun = useRef<DirectionalLight>(null)
  const skyMesh = useRef<ComponentRef<typeof Sky>>(null)
  const sky = useRef<Group>(null)
  const stars = useRef<Group>(null)
  const sunsetDome = useRef<Mesh>(null)
  const sunsetSky = useMemo(() => createSunsetSkyMaterial(), [])
  useEffect(() => () => sunsetSky.dispose(), [sunsetSky])
  // Darkness (0 = day, 1 = night) and warmth (sunset); -1 forces the first frame to set everything.
  const amount = useRef(-1)
  const warmth = useRef(0)
  const lit = useRef(floodlit)

  useFrame(({ scene }, delta) => {
    const target = timeOfDayTargets(sunset ? 'sunset' : night ? 'night' : 'day')
    const first = amount.current < 0 || lit.current !== floodlit
    lit.current = floodlit
    const nextAmount = first ? target.amount : stepToward(amount.current, target.amount, delta)
    const nextWarmth = first ? target.sunset : stepToward(warmth.current, target.sunset, delta)
    const w = nextWarmth

    // The sky follows the environment, warmed at sunset (set every frame: cheap, and it also
    // follows a change of environment).
    const uniforms = skyMesh.current?.material.uniforms
    if (uniforms) {
      uniforms.turbidity.value = lerp(skyLook.turbidity, SUNSET_SKY.turbidity, w)
      uniforms.rayleigh.value = lerp(skyLook.rayleigh, SUNSET_SKY.rayleigh, w)
      uniforms.mieCoefficient.value = lerp(skyLook.mieCoefficient, SUNSET_SKY.mieCoefficient, w)
    }
    // Haze far away (phase 20): only with surroundings; warm at sunset, dark at night.
    if (fog === null) scene.fog = null
    else {
      if (!(scene.fog instanceof Fog)) scene.fog = new Fog(fog, FOG_NEAR, FOG_FAR)
      const dark = lerp(nextAmount, Math.max(0, (nextAmount - SUNSET_DARKNESS) / (1 - SUNSET_DARKNESS)), w)
      scene.fog.color.set(mixColor(mixColor(fog, SUNSET_FOG, w), NIGHT.background, dark))
    }

    // The sun's shadow: on only in photo mode while the sun is up, its box fitted to the stadium.
    const casting = sunCastsShadows(photo, shadowsChosen, nextAmount)
    sunShadowState.casting = casting
    if (skyMesh.current) skyMesh.current.userData.noShadow = true
    if (sun.current) {
      sun.current.castShadow = casting
      if (casting) {
        const frame = shadowFrame(bounds, sceneLight(nextAmount, floodlit, nextWarmth).sunPosition)
        sun.current.position.set(...frame.position)
        const shadow = sun.current.shadow
        const size = SHADOW_MAP_SIZE[quality]
        if (shadow.mapSize.x !== size) {
          shadow.mapSize.set(size, size)
          shadow.map?.dispose()
          shadow.map = null
        }
        const camera = shadow.camera
        if (camera.right !== frame.halfSize || camera.near !== frame.near || camera.far !== frame.far) {
          camera.left = -frame.halfSize
          camera.right = frame.halfSize
          camera.top = frame.halfSize
          camera.bottom = -frame.halfSize
          camera.near = frame.near
          camera.far = frame.far
          camera.updateProjectionMatrix()
        }
      }
    }

    if (!first && nextAmount === amount.current && nextWarmth === warmth.current) return
    amount.current = nextAmount
    warmth.current = nextWarmth
    nightAmount.current = nextAmount
    const light = sceneLight(nextAmount, floodlit, nextWarmth)
    if (ambient.current) {
      ambient.current.intensity = light.ambientIntensity
      ambient.current.color.set(light.ambientColor)
    }
    if (sun.current) {
      sun.current.intensity = light.sunIntensity
      sun.current.color.set(light.sunColor)
      // With a shadow, the light stands farther along the same direction (set above).
      if (!casting) sun.current.position.set(...light.sunPosition)
    }
    // The sun in the sky goes where the light comes from; the sunset sky shows with the warmth.
    if (uniforms) uniforms.sunPosition.value.set(...light.sunPosition)
    setSunsetSky(sunsetSky, nextWarmth, light.sunPosition)
    if (sunsetDome.current) sunsetDome.current.visible = nextWarmth > 0
    if (sky.current) sky.current.visible = light.sky
    if (stars.current) stars.current.visible = !light.sky
    if (scene.background instanceof Color) scene.background.set(light.background)
    else scene.background = new Color(light.background)
  })

  return (
    <>
      <group ref={sky}>
        <Sky ref={skyMesh} sunPosition={SUN_POSITION} distance={10000} />
        {/* Sunset (photo mode): a warm gradient over the day sky. */}
        <mesh ref={sunsetDome} material={sunsetSky} visible={false} frustumCulled={false}>
          <sphereGeometry args={[SUNSET_DOME_RADIUS, 32, 16]} />
        </mesh>
      </group>
      <group ref={stars} visible={false}>
        <Stars radius={3000} depth={500} count={4000} factor={120} saturation={0} fade speed={0} />
      </group>
      <ambientLight ref={ambient} intensity={0.6} />
      <directionalLight ref={sun} position={SUN_POSITION} intensity={1.6} shadow-bias={-0.0005} shadow-normalBias={0.4} />
    </>
  )
}
