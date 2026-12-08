// The material of the distant buildings (phase 20): plain Lambert, with a grid of windows drawn
// by the shader from the world position (3.2 m wide, 3.5 m per floor), so it does not stretch
// with the size of each box. By day the windows are a little darker; at night some of them
// light up (warm yellow), more or less as `night` goes from 0 to 1.

import { MeshLambertMaterial } from 'three'

/** How far into the night the windows are (0 = day, 1 = night): set every frame. */
export function setBuildingNight(material: MeshLambertMaterial, amount: number) {
  ;(material.userData.night as { value: number }).value = amount
}

export function createBuildingMaterial(): MeshLambertMaterial {
  const night = { value: 0 }
  const material = new MeshLambertMaterial({ color: '#ffffff' })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBWorld;\nvarying vec3 vBNormal;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        mat4 bModel = modelMatrix * instanceMatrix;
        vBWorld = (bModel * vec4(transformed, 1.0)).xyz;
        vBNormal = normalize(mat3(bModel) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBWorld;\nvarying vec3 vBNormal;\nuniform float uNight;\nfloat bWindow = 0.0;\nfloat bLit = 0.0;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float side = 1.0 - step(0.5, abs(vBNormal.y));
          bool facesX = abs(vBNormal.x) > 0.5;
          float along = facesX ? vBWorld.z : vBWorld.x;
          float across = facesX ? vBWorld.x : vBWorld.z;
          vec2 cell = vec2(floor(along / 3.2), floor(vBWorld.y / 3.5));
          vec2 inside = vec2(fract(along / 3.2), fract(vBWorld.y / 3.5));
          bWindow = side * step(0.18, inside.x) * step(inside.x, 0.82) * step(0.3, inside.y) * step(inside.y, 0.85) * step(3.5, vBWorld.y);
          bLit = step(0.55, fract(sin(dot(vec3(cell, floor(across)), vec3(12.9898, 78.233, 37.719))) * 43758.5453));
          diffuseColor.rgb *= 1.0 - 0.35 * bWindow;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += bWindow * bLit * uNight * vec3(1.0, 0.82, 0.5);`,
      )
  }
  material.customProgramCacheKey = () => 'building-windows'
  material.userData.night = night
  return material
}
