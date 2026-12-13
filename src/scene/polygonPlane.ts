// A flat piece of ground with holes, from plan points (world [x, z]). Laid flat with a turn of -90°
// about x, so world z = -y of the shape. Used by the sunken stadium (phase 32): the ground at street
// level is holed where the stadium is, and so are the plaza and the lake.

import { Path, Shape, ShapeGeometry, Vector2 } from 'three'

export type PlanPoint = readonly [number, number]

/** The outline `outer` with the `holes` cut out. With `uvSize`, UVs go 0..1 across a square of that size (centered). */
export function polygonPlane(outer: readonly PlanPoint[], holes: readonly (readonly PlanPoint[])[], uvSize?: number): ShapeGeometry {
  const shape = new Shape(outer.map(([x, z]) => new Vector2(x, -z)))
  for (const hole of holes) {
    if (hole.length < 3) continue
    const path = new Path()
    path.moveTo(hole[0][0], -hole[0][1])
    for (const [x, z] of hole.slice(1)) path.lineTo(x, -z)
    path.closePath()
    shape.holes.push(path)
  }
  const geometry = new ShapeGeometry(shape)
  if (uvSize) {
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + uvSize / 2) / uvSize, (uv.getY(i) + uvSize / 2) / uvSize)
  }
  return geometry
}

/** A rectangle as plan points. */
export function rectPoints(xMin: number, xMax: number, zMin: number, zMax: number): PlanPoint[] {
  return [[xMin, zMin], [xMax, zMin], [xMax, zMax], [xMin, zMax]]
}
