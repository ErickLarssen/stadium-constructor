// The painted ribs of metal sheets and tiles on a roof.

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three'

/**
 * The corrugated look of the metal roof: a row of light and shade that repeats every rib
 * (METAL_RIB_PERIOD), multiplied with the roof color. Painted, not modeled: no extra triangles.
 * Far away, the mipmaps blend it into an even, slightly darker color (no flicker).
 */
export const CORRUGATION = (() => {
  const width = 32
  const data = new Uint8Array(width * 4)
  for (let i = 0; i < width; i++) {
    // Trapezoid sheet: flat top, a slope in shade, a groove, a slope in light.
    const t = i / width
    const shade = t < 0.45 ? 1 : t < 0.6 ? 0.78 : t < 0.8 ? 0.86 : 0.95
    const value = Math.round(255 * shade)
    data.set([value, value, value, 255], i * 4)
  }
  const texture = new DataTexture(data, width, 1, RGBAFormat)
  texture.wrapS = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
})()
