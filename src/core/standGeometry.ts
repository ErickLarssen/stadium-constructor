// Geometry of a straight-side stand (the concrete), as plain number arrays.
// Pure functions: no React, no three.js.
//
// Every side is built in the same LOCAL frame, then moved into place:
//   u = along the side (local X), centered on 0, from -length/2 to +length/2
//   d = distance out from the field line (local Z), growing away from the field
//   y = height (Y)
// sideTransform() says how to rotate and move that local frame for each side.

import type { Side, StadiumSpec, Tier } from './spec'

type Vec3 = [number, number, number]

/** One step of the stand, seen from the side. */
export interface Step {
  /** Front and back edge of the step's floor (tread), measured from the field line. */
  dStart: number
  dEnd: number
  /** Height of the step's floor. */
  y: number
}

export type StepTier = Pick<Tier, 'rows' | 'rowDepth' | 'riserHeight' | 'baseHeight' | 'setback'>

/** The stair profile: one step per row, starting at (setback, baseHeight). */
export function buildStepProfile(tier: StepTier): Step[] {
  const steps: Step[] = []
  for (let row = 0; row < tier.rows; row++) {
    const dStart = tier.setback + row * tier.rowDepth
    steps.push({ dStart, dEnd: dStart + tier.rowDepth, y: tier.baseHeight + row * tier.riserHeight })
  }
  return steps
}

/** Flat triangle data, ready to become a three.js BufferGeometry. */
export interface StandGeometryData {
  /** x, y, z of every vertex; every 3 vertices form a triangle. */
  positions: Float32Array
  /** Normal (the direction the surface faces) of every vertex. */
  normals: Float32Array
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/** Collects triangles. Each quad is split into 2 triangles facing `normal`. */
class TriangleBuilder {
  positions: number[] = []
  normals: number[] = []

  /** Adds the rectangle p0-p1-p2-p3 (corners in order around it), facing `normal`. */
  quad(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, normal: Vec3) {
    // three.js only draws the "front" of a triangle, decided by the order of its corners.
    // If the order would make it face the wrong way, reverse it.
    const facing = cross(subtract(p1, p0), subtract(p2, p0))
    const corners = dot(facing, normal) >= 0 ? [p0, p1, p2, p0, p2, p3] : [p0, p2, p1, p0, p3, p2]
    for (const corner of corners) {
      this.positions.push(...corner)
      this.normals.push(...normal)
    }
  }

  build(): StandGeometryData {
    return { positions: new Float32Array(this.positions), normals: new Float32Array(this.normals) }
  }
}

const UP: Vec3 = [0, 1, 0]
const TOWARD_FIELD: Vec3 = [0, 0, -1]
const AWAY_FROM_FIELD: Vec3 = [0, 0, 1]
const LEFT_END: Vec3 = [-1, 0, 0]
const RIGHT_END: Vec3 = [1, 0, 0]

/**
 * The concrete of a straight stand: the stair profile stretched along the side.
 * Surfaces: front wall, step floors (treads), step fronts (risers), back wall
 * and the two staircase-shaped end caps. The bottom sits on the ground and is not drawn.
 */
export function buildSideStandGeometry(tier: StepTier, length: number): StandGeometryData {
  const steps = buildStepProfile(tier)
  const out = new TriangleBuilder()
  if (steps.length === 0 || length <= 0) return out.build()

  const u0 = -length / 2
  const u1 = length / 2
  const first = steps[0]
  const last = steps[steps.length - 1]

  // Front wall: from the ground up to the first row.
  if (first.y > 0) {
    out.quad([u0, 0, first.dStart], [u1, 0, first.dStart], [u1, first.y, first.dStart], [u0, first.y, first.dStart], TOWARD_FIELD)
  }

  steps.forEach((step, i) => {
    // Tread: the floor of the step, where the seats stand.
    out.quad([u0, step.y, step.dStart], [u1, step.y, step.dStart], [u1, step.y, step.dEnd], [u0, step.y, step.dEnd], UP)

    // Riser: the small vertical front of the next step.
    const next = steps[i + 1]
    if (next && next.y > step.y) {
      out.quad([u0, step.y, step.dEnd], [u1, step.y, step.dEnd], [u1, next.y, step.dEnd], [u0, next.y, step.dEnd], TOWARD_FIELD)
    }

    // End caps: each step adds a column (ground to tread) to the staircase shape at both ends.
    if (step.y > 0) {
      for (const [u, normal] of [[u0, LEFT_END], [u1, RIGHT_END]] as const) {
        out.quad([u, 0, step.dStart], [u, 0, step.dEnd], [u, step.y, step.dEnd], [u, step.y, step.dStart], normal)
      }
    }
  })

  // Back wall: from the last row down to the ground.
  if (last.y > 0) {
    out.quad([u0, 0, last.dEnd], [u1, 0, last.dEnd], [u1, last.y, last.dEnd], [u0, last.y, last.dEnd], AWAY_FROM_FIELD)
  }

  return out.build()
}

/** Where a side goes: rotate its local frame around Y, then move it. */
export interface SideTransform {
  position: Vec3
  rotationY: number
}

/**
 * Places the local frame of a side so that local "d" points away from the field:
 *   east (+Z): no rotation        west (-Z): half turn
 *   north (+X): quarter turn      south (-X): quarter turn the other way
 */
export function sideTransform(side: Side, field: StadiumSpec['field']): SideTransform {
  const halfLength = field.length / 2
  const halfWidth = field.width / 2
  switch (side) {
    case 'east':
      return { position: [0, 0, halfWidth], rotationY: 0 }
    case 'west':
      return { position: [0, 0, -halfWidth], rotationY: Math.PI }
    case 'north':
      return { position: [halfLength, 0, 0], rotationY: Math.PI / 2 }
    case 'south':
      return { position: [-halfLength, 0, 0], rotationY: -Math.PI / 2 }
  }
}

/** Applies a SideTransform to a local point (same math three.js uses for a Y rotation). */
export function applySideTransform(transform: SideTransform, point: Vec3): Vec3 {
  const cos = Math.cos(transform.rotationY)
  const sin = Math.sin(transform.rotationY)
  const [x, y, z] = point
  return [
    x * cos + z * sin + transform.position[0],
    y + transform.position[1],
    -x * sin + z * cos + transform.position[2],
  ]
}
