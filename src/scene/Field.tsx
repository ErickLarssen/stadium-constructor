// Draws the ground, the grass (pitch + runoff strip) and the painted lines.
// It only draws: the shapes come from computeFieldLines in src/core.
// The field size comes from the StadiumSpec (spec.field), read from the store.

import { useEffect, useMemo } from 'react'
import { Color, DataTexture, LinearMipmapLinearFilter, Path, Shape, ShapeGeometry, SRGBColorSpace, Vector2 } from 'three'
import { pitHoles } from '../core/benchGeometry'
import type { GroundRect } from '../core/benches'
import { grassPatternImage } from '../core/grassPattern'
import { computeFieldLines, type FieldLine } from '../core/fieldLines'
import { STADIUM_FLOOR_COLOR, stadiumFloorOutline } from '../core/stadiumFloor'
import { environmentLook, GROUND_TILE } from '../core/surroundings'
import { groundTexture, groundTint } from './groundTexture'
import { streetHole } from '../core/sunkenSite'
import { polygonPlane, rectPoints } from './polygonPlane'
import { useStadiumStore } from '../store/useStadiumStore'
import SurfaceMaterial from './SurfaceMaterial'

// Flat things are stacked a few centimeters apart so they do not flicker
// ("z-fighting") when the camera is far away.
const GROUND_Y = -0.05
/** The stadium's own floor, above the environment's ground and the plaza (-0.03), below the runoff. */
const FLOOR_Y = -0.015
const RUNOFF_Y = 0
const PITCH_Y = 0.02
const LINES_Y = 0.04

// Planes are created standing up (XY). This rotation lays them flat on the ground.
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0]

const GROUND_SIZE = 12000
const PIT_SHADE = 0.85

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

/**
 * A flat rectangle (width along x, depth along z, centered) with rectangular holes, for the ground
 * around the pits of sunken benches (phase 18). Built in the plane's own frame: with the FLAT turn,
 * world z is minus the plane's y. Holes are clipped to the rectangle.
 */
function holedPlane(width: number, depth: number, holes: readonly GroundRect[]): ShapeGeometry {
  const shape = new Shape()
  shape.moveTo(-width / 2, -depth / 2)
  shape.lineTo(width / 2, -depth / 2)
  shape.lineTo(width / 2, depth / 2)
  shape.lineTo(-width / 2, depth / 2)
  shape.closePath()
  const margin = 0.01
  for (const hole of holes) {
    const x0 = Math.max(hole.xMin, -width / 2 + margin)
    const x1 = Math.min(hole.xMax, width / 2 - margin)
    const y0 = Math.max(-hole.zNear, -depth / 2 + margin)
    const y1 = Math.min(-hole.zFar, depth / 2 - margin)
    if (x1 <= x0 || y1 <= y0) continue
    const path = new Path()
    path.moveTo(x0, y0)
    path.lineTo(x0, y1)
    path.lineTo(x1, y1)
    path.lineTo(x1, y0)
    path.closePath()
    shape.holes.push(path)
  }
  const geometry = new ShapeGeometry(shape)
  // UVs 0..1 across the rectangle, like a plain plane (ShapeGeometry gives them in meters).
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + width / 2) / width, (uv.getY(i) + depth / 2) / depth)
  return geometry
}

/** The stadium floor: the outline of core/stadiumFloor.ts, holed where the pits of sunken benches are. */
function floorGeometry(outline: readonly [number, number][], holes: readonly GroundRect[]): ShapeGeometry {
  // Plane frame: world z = -y.
  const shape = new Shape(outline.map(([x, z]) => new Vector2(x, -z)))
  for (const hole of holes) {
    const path = new Path()
    path.moveTo(hole.xMin, -hole.zNear)
    path.lineTo(hole.xMin, -hole.zFar)
    path.lineTo(hole.xMax, -hole.zFar)
    path.lineTo(hole.xMax, -hole.zNear)
    path.closePath()
    shape.holes.push(path)
  }
  return new ShapeGeometry(shape)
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

  // Sunken benches (phase 18): the ground and the runoff strip open where the pits are.
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const layout = useStadiumStore((state) => state.spec.layout)
  const benches = useStadiumStore((state) => state.spec.benches)
  const holes = useMemo(() => pitHoles({ tiers, field, layout, benches }), [tiers, field, layout, benches])
  const holed = useMemo(
    () => (holes.length === 0 ? null : { ground: holedPlane(GROUND_SIZE, GROUND_SIZE, holes), runoff: holedPlane(runoffLength, runoffWidth, holes) }),
    [holes, runoffLength, runoffWidth],
  )
  // Inside the stadium, its own neutral floor, whatever the environment around it.
  const outline = useMemo(() => stadiumFloorOutline({ tiers, field, layout }), [tiers, field, layout])
  const floor = useMemo(() => (outline ? floorGeometry(outline, holes) : null), [outline, holes])
  useEffect(() => () => floor?.dispose(), [floor])
  useEffect(
    () => () => {
      holed?.ground.dispose()
      holed?.runoff.dispose()
    },
    [holed],
  )

  // The ground around the stadium: its color and kind come from the environment (phase 20).
  const surroundings = useStadiumStore((state) => state.spec.surroundings)
  const look = environmentLook({ surroundings })
  const ground = useMemo(() => groundTexture(look.groundKind, GROUND_SIZE / GROUND_TILE), [look.groundKind])
  useEffect(() => () => ground?.dispose(), [ground])
  const tint = useMemo(() => groundTint(look.groundColor, ground !== null), [look.groundColor, ground])

  // A sunken stadium (phase 32, step 3): the ground around goes up to the street, holed where the
  // stadium is (earth, hill) or where the lot is (lake); the bottom stays here, holed where the benches' pits are.
  const site = useStadiumStore((state) => state.spec.site)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const pit = useMemo(() => {
    const hole = streetHole({ tiers, field, layout, roof, facade, site })
    if (!site?.sunken || !hole) return null
    const half = GROUND_SIZE / 2
    const shifted = holes.map((h) => ({ xMin: h.xMin - site.offsetX, xMax: h.xMax - site.offsetX, zNear: h.zNear - site.offsetZ, zFar: h.zFar - site.offsetZ }))
    return {
      depth: site.sunken.depth,
      center: [site.offsetX, site.offsetZ] as const,
      around: polygonPlane(rectPoints(-half, half, -half, half), [hole], GROUND_SIZE),
      floor: holedPlane(site.length, site.width, shifted),
    }
  }, [tiers, field, layout, roof, facade, site, holes])
  useEffect(
    () => () => {
      pit?.around.dispose()
      pit?.floor.dispose()
    },
    [pit],
  )
  const pitTexture = useMemo(() => (site?.sunken ? groundTexture(look.groundKind, Math.max(site.length, site.width) / GROUND_TILE) : null), [site, look.groundKind])
  useEffect(() => () => pitTexture?.dispose(), [pitTexture])
  // The bottom of the pit a little darker than the street around, so the depth reads from above (a look).
  const pitTint = useMemo(() => tint.clone().multiplyScalar(PIT_SHADE), [tint])

  return (
    <group>
      {/* Large ground, so the field does not look like it is floating. */}
      <mesh position={[0, GROUND_Y + (pit?.depth ?? 0), 0]} rotation={FLAT} geometry={pit?.around ?? holed?.ground}>
        {!pit && !holed && <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />}
        <SurfaceMaterial key={ground ? look.groundKind : 'plain'} surface="paving" color={tint} map={ground} />
      </mesh>
      {pit && (
        <mesh position={[pit.center[0], GROUND_Y, pit.center[1]]} rotation={FLAT} geometry={pit.floor}>
          <meshLambertMaterial key={pitTexture ? look.groundKind : 'plain'} color={pitTint} map={pitTexture} />
        </mesh>
      )}

      {floor && (
        <mesh position={[0, FLOOR_Y, 0]} rotation={FLAT} geometry={floor}>
          <SurfaceMaterial surface="concrete" color={STADIUM_FLOOR_COLOR} />
        </mesh>
      )}

      {/* Runoff strip around the pitch (darker green). */}
      <mesh position={[0, RUNOFF_Y, 0]} rotation={FLAT} geometry={holed?.runoff}>
        {!holed && <planeGeometry args={[runoffLength, runoffWidth]} />}
        <SurfaceMaterial surface="grass" color="#2f6b2a" />
      </mesh>

      {/* The pitch itself. */}
      <mesh position={[0, PITCH_Y, 0]} rotation={FLAT}>
        <planeGeometry args={[field.length, field.width]} />
        {grassTexture ? (
          <SurfaceMaterial key="pattern" surface="grass" map={grassTexture} />
        ) : (
          <SurfaceMaterial key="plain" surface="grass" color={GRASS_COLOR} />
        )}
      </mesh>

      {lines.map((line, index) => (
        <Line key={index} line={line} />
      ))}
    </group>
  )
}
