// The skin around the stadium (phase 17): the outline the facade styles and the LED facade are
// built on. Pure functions: no React, no three.js.
//
//   seen from the side (one section)
//        ┌─┐ <- back of the roof (when there is one)
//        │ ║ <- skin, `offset` outside the wall, from SKIN_BOTTOM to the top
//   stand│ ║
//   ─────┘ ║
//
// One piece per built section (sides and corners): the outline at the ground (world points),
// the distance walked along it, and the bottom and top of the skin there.

import { cross, type Vec3 } from './meshBuilder'
import { placementBoxWall } from './boxWall'
import { ALL_PLACEMENTS, BACK_WALL_THICKNESS, roofTopAt, stadiumRoofSpans } from './roofGeometry'
import { samePlacement } from './screens'
import { isSectionBuilt, resolvePlanLayout, tierSectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierBackEdge, tierTopHeight, tierAt } from './tierLayout'

/** The skin starts this high (a dark plinth under it). */
export const SKIN_BOTTOM = 0.3

export interface SkinSection {
  placement: SectionPlacement
  /** The outline at the ground (world, y = 0), in order. */
  points: Vec3[]
  /** Meters walked along the outline up to each point (starts at 0). */
  distances: number[]
  /** Outward unit vector (horizontal) of each piece between two points. */
  normals: Vec3[]
  bottom: number
  top: number
}

type SkinSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>

/** The skin of a stadium, `offset` meters outside its outer walls. */
export function facadeSkin(spec: SkinSpec, offset: number): SkinSection[] {
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const spans = stadiumRoofSpans(tiers, spec.roof, layout)
  const sections: SkinSection[] = []
  for (const placement of ALL_PLACEMENTS) {
    const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement))).map((tier) => tierAt(tier, placement))
    if (built.length === 0) continue
    const outer = built.reduce((a, b) => (tierBackEdge(b) > tierBackEdge(a) ? b : a))
    // A "paredão de camarotes" (phase 26): the skin wraps it.
    const wall = placementBoxWall(tiers, placement, layout)
    let d = Math.max(tierBackEdge(outer), wall?.to ?? 0)
    let top = Math.max(...built.map((tier) => tierTopHeight(tier)), wall?.top ?? 0)
    // With a roof, the skin goes up its back too.
    const span = spans.find((s) => samePlacement(s.placement, placement))?.span
    if (span) {
      d = Math.max(d, span.dBack + BACK_WALL_THICKNESS)
      top = Math.max(top, roofTopAt(span, spec.roof.style, span.dBack))
    }
    d += offset
    if (top <= SKIN_BOTTOM + 0.5) continue
    const transform = sectionTransform(placement, spec.field)
    // A corner ramp (phase 26): its plan moves the back edge onto the ramp.
    const plan = tierSectionPlan(placement, outer, layout, spec.field)
    const toWorld = (p: [number, number]): Vec3 => applyTransform(transform, [p[0], 0, p[1]])
    const path = plan.path(d).map(toWorld)
    const out = plan.path(d + 1).map(toWorld)
    const points: Vec3[] = [path[0]]
    const normals: Vec3[] = []
    const distances = [0]
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]
      const b = path[i + 1]
      const length = Math.hypot(b[0] - a[0], b[2] - a[2])
      if (length < 1e-6) continue
      // Outward: toward the outline one meter farther out.
      let normal = cross([b[0] - a[0], 0, b[2] - a[2]], [0, 1, 0])
      if (normal[0] * (out[i][0] - a[0]) + normal[2] * (out[i][2] - a[2]) < 0) normal = [-normal[0], 0, -normal[2]]
      const size = Math.hypot(normal[0], normal[2])
      normals.push([normal[0] / size, 0, normal[2] / size])
      points.push(b)
      distances.push(distances[distances.length - 1] + length)
    }
    if (normals.length === 0) continue
    sections.push({ placement, points, distances, normals, bottom: SKIN_BOTTOM, top })
  }
  return sections
}

/** Length of a skin section (meters). */
export function skinLength(section: SkinSection): number {
  return section.distances[section.distances.length - 1]
}

/** A point of a skin section `s` meters along it, at height y: position, direction along it, outward normal. */
export function skinPoint(section: SkinSection, s: number, y: number): { position: Vec3; along: Vec3; normal: Vec3 } {
  const { points, distances, normals } = section
  let i = 0
  while (i < normals.length - 1 && distances[i + 1] < s) i++
  const a = points[i]
  const b = points[i + 1]
  const length = distances[i + 1] - distances[i]
  const t = Math.min(1, Math.max(0, (s - distances[i]) / length))
  return {
    position: [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t],
    along: [(b[0] - a[0]) / length, 0, (b[2] - a[2]) / length],
    normal: normals[i],
  }
}

export interface SkinMesh {
  positions: Float32Array
  normals: Float32Array
  /** Texture coordinates in meters: u along the outline, v up from the bottom of the skin. */
  uvs: Float32Array
  /** 0 at the bottom of the skin, 1 at its top, one per vertex. */
  heights: Float32Array
  /**
   * For the club crest repeated on the LED (phase 19), four per vertex: meters from the middle
   * of the section along the wall (growing to the right of someone outside looking at it), meters
   * up from the middle of its height, the size of the crest there (CREST_ON_SKIN of the height,
   * at most MAX_SKIN_CREST), and half the length of the section (only whole crests are drawn; 0 on
   * a section with a sharp fold, like the corner of a square stadium, so no crest bends round it).
   */
  crest: Float32Array
}

/** The crest on the skin: this share of the wall height, and at most this many meters. */
export const CREST_ON_SKIN = 0.6
export const MAX_SKIN_CREST = 20
/** A turn sharper than this between two pieces of a section is a fold: no crests on that section. */
export const CREST_FOLD_DEGREES = 30

/** Whether the outline of a section turns sharply somewhere (its normals). */
export function hasFold(normals: readonly Vec3[]): boolean {
  const limit = Math.cos((CREST_FOLD_DEGREES * Math.PI) / 180)
  for (let i = 1; i < normals.length; i++) {
    const a = normals[i - 1]
    const b = normals[i]
    if (a[0] * b[0] + a[2] * b[2] < limit) return true
  }
  return false
}

/** The skin as triangles facing out (two per piece of outline). */
export function skinMesh(sections: readonly SkinSection[]): SkinMesh {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const heights: number[] = []
  const crest: number[] = []
  for (const section of sections) {
    const { points, distances, bottom, top } = section
    const length = distances[distances.length - 1]
    const crestSize = Math.min(MAX_SKIN_CREST, (top - bottom) * CREST_ON_SKIN)
    const crestHalf = hasFold(section.normals) ? 0 : length / 2
    section.normals.forEach((normal, i) => {
      const a = points[i]
      const b = points[i + 1]
      // Corners: [point, height 0..1]. Seen from outside, a → b runs to the left or right:
      // the winding is chosen so the triangles face the normal.
      const facing = cross([b[0] - a[0], 0, b[2] - a[2]], [0, 1, 0])
      const forward = facing[0] * normal[0] + facing[2] * normal[2] > 0
      const quad: [Vec3, number, number][] = [
        [a, distances[i], 0],
        [b, distances[i + 1], 0],
        [b, distances[i + 1], 1],
        [a, distances[i], 1],
      ]
      const order = forward ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
      // To the right of someone outside facing the wall: (nz, 0, -nx). Does a → b go that way?
      const rightward = (b[0] - a[0]) * normal[2] - (b[2] - a[2]) * normal[0] >= 0 ? 1 : -1
      for (const k of order) {
        const [p, u, h] = quad[k]
        const y = bottom + (top - bottom) * h
        positions.push(p[0], y, p[2])
        normals.push(...normal)
        uvs.push(u, y - bottom)
        heights.push(h)
        crest.push(rightward * (u - length / 2), y - (bottom + top) / 2, crestSize, crestHalf)
      }
    })
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), heights: new Float32Array(heights), crest: new Float32Array(crest) }
}
