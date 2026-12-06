// Draws the ground, the grass (pitch + runoff strip) and the painted lines.
// It only draws: the shapes come from computeFieldLines in src/core.
// The field size comes from the StadiumSpec (spec.field), read from the store.

import { useEffect, useMemo } from 'react'
import { Color, DataTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { grassPatternImage } from '../core/grassPattern'
import { computeFieldLines, type FieldLine } from '../core/fieldLines'
import { useStadiumStore } from '../store/useStadiumStore'

// Flat things are stacked a few centimeters apart so they do not flicker
// ("z-fighting") when the camera is far away.
const GROUND_Y = -0.05
const RUNOFF_Y = 0
const PITCH_Y = 0.02
const LINES_Y = 0.04

// Planes are created standing up (XY). This rotation lays them flat on the ground.
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0]

const GROUND_SIZE = 12000

const GRASS_COLOR = '#3f8a36'
/** The lighter shade of the mowing pattern. */
const GRASS_LIGHT_COLOR = '#4f9d45'
/** Pixels of the pattern texture per meter of pitch (5.5 m bands get ~27 px: crisp enough). */
const PATTERN_PIXELS_PER_METER = 5

function Line({ line }: { line: FieldLine }) {
  switch (line.kind) {
    case 'strip':
      return (
        <mesh position={[line.x, LINES_Y, line.z]} rotation={FLAT}>
          <planeGeometry args={[line.sizeX, line.sizeZ]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )
    case 'ring':
      return (
        <mesh position={[line.x, LINES_Y, line.z]} rotation={FLAT}>
          <ringGeometry args={[line.innerRadius, line.outerRadius, 96]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )
    case 'spot':
      return (
        <mesh position={[line.x, LINES_Y, line.z]} rotation={FLAT}>
          <circleGeometry args={[line.radius, 24]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )
  }
}

export default function Field() {
  // Only the field part of the spec: changing a tier does not redraw the field.
  const field = useStadiumStore((state) => state.spec.field)

  const pattern = useStadiumStore((state) => state.spec.pitch?.pattern ?? 'plain')

  // Recompute the lines only if the field size changes.
  const lines = useMemo(() => computeFieldLines(field), [field])

  // The mowing pattern as a texture (only when the pattern or the field size changes).
  const grassTexture = useMemo(() => {
    if (pattern === 'plain') return null
    const width = Math.round(field.length * PATTERN_PIXELS_PER_METER)
    const height = Math.round(field.width * PATTERN_PIXELS_PER_METER)
    const image = grassPatternImage(pattern, field, width, height)
    // The colors as they are written (sRGB bytes): the texture is marked sRGB, so three.js converts it once.
    const bytes = (hex: string) => {
      const value = new Color(hex).getHex()
      return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
    }
    const dark = bytes(GRASS_COLOR)
    const light = bytes(GRASS_LIGHT_COLOR)
    const rgba = new Uint8Array(width * height * 4)
    for (let row = 0; row < height; row++) {
      // The texture's first row is the side at +Z (the plane is laid flat): read the image upside down.
      const source = (height - 1 - row) * width
      for (let column = 0; column < width; column++) {
        const c = image[source + column] ? light : dark
        const o = (row * width + column) * 4
        rgba[o] = c[0]
        rgba[o + 1] = c[1]
        rgba[o + 2] = c[2]
        rgba[o + 3] = 255
      }
    }
    const texture = new DataTexture(rgba, width, height)
    texture.colorSpace = SRGBColorSpace
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 4
    texture.needsUpdate = true
    return texture
  }, [pattern, field])
  useEffect(() => () => grassTexture?.dispose(), [grassTexture])

  const runoffLength = field.length + 2 * field.runoff
  const runoffWidth = field.width + 2 * field.runoff

  return (
    <group>
      {/* Large neutral ground, so the field does not look like it is floating. */}
      <mesh position={[0, GROUND_Y, 0]} rotation={FLAT}>
        <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
        <meshLambertMaterial color="#7d7768" />
      </mesh>

      {/* Runoff strip around the pitch (darker green). */}
      <mesh position={[0, RUNOFF_Y, 0]} rotation={FLAT}>
        <planeGeometry args={[runoffLength, runoffWidth]} />
        <meshLambertMaterial color="#2f6b2a" />
      </mesh>

      {/* The pitch itself. */}
      <mesh position={[0, PITCH_Y, 0]} rotation={FLAT}>
        <planeGeometry args={[field.length, field.width]} />
        {grassTexture ? (
          <meshLambertMaterial key="pattern" map={grassTexture} />
        ) : (
          <meshLambertMaterial key="plain" color={GRASS_COLOR} />
        )}
      </mesh>

      {lines.map((line, index) => (
        <Line key={index} line={line} />
      ))}
    </group>
  )
}
