// The sunset sky (phase 22, photo mode): the material of a dome just inside the day sky, with a
// gradient from the horizon to the top (core/dayNight.ts, SUNSET_SKY_COLORS) and a glow around
// the sun. SceneLighting draws the dome and sets, frame by frame, how much of it shows (the
// warmth) and where the sun is. The day sky of drei alone looks pale at sunset with the exposure
// the rest of the scene needs.

import { BackSide, Color, ShaderMaterial, Vector3 } from 'three'
import { SUNSET_SKY_COLORS, type Vec3 } from '../core/dayNight'

/** Radius of the dome: inside the day sky (distance 10000) and the camera's far plane. */
export const SUNSET_DOME_RADIUS = 9000

const vertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uHorizon;
  uniform vec3 uMiddle;
  uniform vec3 uZenith;
  uniform vec3 uGlow;
  uniform vec3 uSun;
  uniform float uOpacity;
  varying vec3 vDirection;
  void main() {
    vec3 direction = normalize(vDirection);
    float h = max(direction.y, 0.0);
    vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, 0.12, h));
    color = mix(color, uZenith, smoothstep(0.1, 0.6, h));
    // Glow around the sun: wide and soft, plus a small bright core.
    float toward = max(dot(direction, uSun), 0.0);
    color += uGlow * (0.55 * pow(toward, 6.0) + 0.9 * pow(toward, 200.0));
    gl_FragColor = vec4(color, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createSunsetSkyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uHorizon: { value: new Color(SUNSET_SKY_COLORS.horizon) },
      uMiddle: { value: new Color(SUNSET_SKY_COLORS.middle) },
      uZenith: { value: new Color(SUNSET_SKY_COLORS.zenith) },
      uGlow: { value: new Color(SUNSET_SKY_COLORS.glow) },
      uSun: { value: new Vector3(1, 0, 0) },
      uOpacity: { value: 0 },
    },
    side: BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}

/** How much of the sunset sky shows (0 to 1) and where the sun is. */
export function setSunsetSky(material: ShaderMaterial, opacity: number, sun: Vec3): void {
  material.uniforms.uOpacity.value = opacity
  ;(material.uniforms.uSun.value as Vector3).set(...sun).normalize()
}
