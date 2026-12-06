// Textures of the facade styles, drawn once with the browser canvas (no image files). They are
// grey: the material color tints them with the facade color. The skin's texture coordinates are
// in meters, so `repeat` sets how many meters one copy of the picture covers.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { GEOMETRIC_TILE, geometricMaskAt } from '../core/decorations'

/** Concrete: one picture is a 4 × 4 m block of 2 × 2 panels, with joints and form-tie holes. */
export const CONCRETE_METERS = 4
/** Metal: one picture is 1 m of corrugated sheet (vertical ribs). */
export const METAL_METERS = 1

function texture(canvas: HTMLCanvasElement, meters: number): CanvasTexture {
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(1 / meters, 1 / meters)
  map.anisotropy = 8
  return map
}

export function concreteTexture(): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e6e6e6'
  ctx.fillRect(0, 0, size, size)
  // Light speckles (always the same: a fixed sequence, not random).
  let seed = 7
  const next = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 1800; i++) {
    const shade = 200 + Math.floor(next() * 55)
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    ctx.fillRect(next() * size, next() * size, 2, 2)
  }
  // Joints between the panels and the holes of the form ties.
  ctx.fillStyle = '#9a9a9a'
  for (const at of [0, size / 2]) {
    ctx.fillRect(at, 0, 3, size)
    ctx.fillRect(0, at, size, 3)
  }
  ctx.fillStyle = '#a8a8a8'
  for (const x of [32, 96, 160, 224]) {
    for (const y of [32, 96, 160, 224]) {
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return texture(canvas, CONCRETE_METERS)
}

export function metalTexture(): CanvasTexture {
  const width = 128
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = 32
  const ctx = canvas.getContext('2d')!
  // Ribs: light on one flank, dark on the other, like a lit corrugated sheet.
  const gradient = ctx.createLinearGradient(0, 0, width, 0)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.35, '#d9d9d9')
  gradient.addColorStop(0.5, '#a6a6a6')
  gradient.addColorStop(0.65, '#d0d0d0')
  gradient.addColorStop(1, '#ffffff')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, 32)
  return texture(canvas, METAL_METERS)
}

/** Geometric screen: one tile (GEOMETRIC_TILE meters), white where solid, transparent where open. */
export function geometricTexture(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(size, size)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const solid = geometricMaskAt(((px + 0.5) / size) * GEOMETRIC_TILE, ((py + 0.5) / size) * GEOMETRIC_TILE)
      const i = (py * size + px) * 4
      image.data[i] = image.data[i + 1] = image.data[i + 2] = 255
      image.data[i + 3] = solid ? 255 : 0
    }
  }
  ctx.putImageData(image, 0, 0)
  return texture(canvas, GEOMETRIC_TILE)
}
