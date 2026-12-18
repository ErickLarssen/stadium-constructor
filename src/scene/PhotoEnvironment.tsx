// What the realistic materials reflect in photo mode (phase 38, step 2): a sky gradient over a ground,
// drawn by code into a small blurred cube picture (three's PMREM, no file downloaded), following day,
// sunset and night (core/materials.ts). Only made in photo mode; the editor has no environment.
//
// The picture is given to each realistic material (SurfaceMaterial), not to the whole scene: that way
// each surface says how much it reflects (three ignores that when the scene holds the picture), and
// the Lambert materials of the editor are not touched.

import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry } from 'three'
import { ENVIRONMENT_LOOK, environmentTime } from '../core/materials'
import { usePhotoStore } from '../store/usePhotoStore'
import { useViewStore } from '../store/useViewStore'
import { usePhotoEnvironment } from './photoEnvironmentState'

function skyMaterial(zenith: string, horizon: string, ground: string): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uZenith: { value: new Color(zenith) }, uHorizon: { value: new Color(horizon) }, uGround: { value: new Color(ground) } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround; varying vec3 vDir;
      void main() {
        float y = normalize(vDir).y;
        vec3 sky = mix(uHorizon, uZenith, pow(max(y, 0.0), 0.6));
        vec3 ground = mix(uHorizon, uGround, smoothstep(0.0, 0.08, -y));
        gl_FragColor = vec4(y >= 0.0 ? sky : ground, 1.0);
      }`,
  })
}

export default function PhotoEnvironment() {
  const gl = useThree((state) => state.gl)
  const photo = usePhotoStore((state) => state.active && state.finish)
  const sunset = usePhotoStore((state) => state.sunset)
  const night = useViewStore((state) => state.night)
  const time = environmentTime(night, sunset)
  useEffect(() => {
    if (!photo) return
    const look = ENVIRONMENT_LOOK[time]
    const material = skyMaterial(look.zenith, look.horizon, look.ground)
    const geometry = new SphereGeometry(1, 32, 16)
    const scene = new Scene()
    scene.add(new Mesh(geometry, material))
    const pmrem = new PMREMGenerator(gl)
    const target = pmrem.fromScene(scene, 0, 0.1, 10)
    usePhotoEnvironment.setState({ map: target.texture, intensity: look.intensity })
    return () => {
      usePhotoEnvironment.setState({ map: null, intensity: 0 })
      target.dispose()
      pmrem.dispose()
      material.dispose()
      geometry.dispose()
    }
  }, [gl, photo, time])
  return null
}
