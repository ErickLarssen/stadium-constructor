// The material of the LED facade: draws the pattern on the graphics card from the position of
// each pixel (core/ledFacade.ts, ledPatternAt, says the same in plain TypeScript, with tests).
// Only a few numbers change per frame (time, day/night glow): no picture is redrawn.
// Any mesh with a `height` attribute (0 bottom .. 1 top) can use it, like the facades of phase 17.

import { Color, ShaderMaterial } from 'three'
import { type LedPattern, PULSE_LOW, PULSE_RATE, STRIPE_SPEED, STRIPES, WAVE_SPEED, WAVES } from '../core/ledFacade'

const PATTERNS: Record<LedPattern, number> = { solid: 0, gradient: 1, stripes: 2, pulse: 3, waves: 4 }

const vertexShader = /* glsl */ `
  attribute float height;
  varying vec3 vWorld;
  varying float vHeight;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vHeight = height;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 primary;
  uniform vec3 secondary;
  uniform float seconds;
  uniform float glow;
  uniform int pattern;
  uniform float dotted;
  varying vec3 vWorld;
  varying float vHeight;
  const float TAU = 6.28318530718;
  void main() {
    float around = atan(vWorld.z, vWorld.x) / TAU + 0.5;
    float mixing = 0.0;
    float brightness = 1.0;
    if (pattern == 1) mixing = vHeight;
    else if (pattern == 2) mixing = step(0.5, fract((around - seconds * ${STRIPE_SPEED.toFixed(4)}) * ${STRIPES.toFixed(1)}));
    else if (pattern == 3) brightness = ${PULSE_LOW.toFixed(3)} + ${(1 - PULSE_LOW).toFixed(3)} * (0.5 + 0.5 * cos(TAU * ${PULSE_RATE.toFixed(3)} * seconds));
    else if (pattern == 4) mixing = 0.5 + 0.5 * sin(TAU * (around * ${WAVES.toFixed(1)} + vHeight * 0.5 - seconds * ${WAVE_SPEED.toFixed(3)}));
    // A fine grid of LED dots (about 0.4 m apart), so it reads as a screen and not as paint.
    float dots = mix(1.0, 0.82 + 0.18 * step(0.3, fract(vWorld.y * 2.5)) * step(0.3, fract(around * 1200.0)), dotted);
    vec3 color = mix(primary, secondary, mixing) * brightness * dots * glow;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

export function createLedFacadeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      primary: { value: new Color() },
      secondary: { value: new Color() },
      seconds: { value: 0 },
      glow: { value: 1 },
      pattern: { value: 0 },
      dotted: { value: 1 },
    },
    vertexShader,
    fragmentShader,
    toneMapped: false,
  })
}

/** Sets the colors and the pattern (when the stadium changes). */
export function setLedFacade(material: ShaderMaterial, pattern: LedPattern, primary: string, secondary: string) {
  material.uniforms.pattern.value = PATTERNS[pattern]
  ;(material.uniforms.primary.value as Color).set(primary)
  ;(material.uniforms.secondary.value as Color).set(secondary)
}
