// Draws the ground, the grass (pitch + runoff strip) and the painted lines.
// It only draws: the shapes come from computeFieldLines in src/core.
// The field size comes from the StadiumSpec (spec.field), read from the store.

import { useMemo } from 'react'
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

  // Recompute the lines only if the field size changes.
  const lines = useMemo(() => computeFieldLines(field), [field])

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
        <meshLambertMaterial color="#3f8a36" />
      </mesh>

      {lines.map((line, index) => (
        <Line key={index} line={line} />
      ))}
    </group>
  )
}
