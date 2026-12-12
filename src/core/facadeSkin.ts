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

import { ENVELOPE_THICKNESS, type EnvelopeSpec, envelopePoint, envelopeSections, standEdges, stadiumEnvelope } from './envelope'
import { cross, type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'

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

/** What the skin depends on. The last three only matter with an envelope (phase 29). */
export type SkinSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'> & Partial<Pick<EnvelopeSpec, 'envelope' | 'exits' | 'towers'>>

/** A skin section from its outline and the outline a little farther out (which tells where outside is). */
function skinSection(placement: SectionPlacement, path: readonly Vec3[], out: readonly Vec3[], top: number): SkinSection | null {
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
  return normals.length === 0 ? null : { placement, points, distances, normals, bottom: SKIN_BOTTOM, top }
}

/**
 * The skin of a stadium, `offset` meters outside its outer walls; with an envelope (phase 29),
 * outside the envelope instead, all around and the same height everywhere. Everything that goes
 * on the facade (styles, LED, sign, decorations) is built on this, so it follows the envelope.
 */
export function facadeSkin(spec: SkinSpec, offset: number): SkinSection[] {
  const envelope = stadiumEnvelope(spec)
  if (envelope) {
    if (envelope.top <= SKIN_BOTTOM + 0.5) return []
    const at = (angle: number, d: number): Vec3 => {
      const [x, z] = envelopePoint(envelope, angle, ENVELOPE_THICKNESS + d)
      return [x, 0, z]
    }
    return envelopeSections(envelope, spec.field).flatMap(({ placement, angles }) => {
      const section = skinSection(placement, angles.map((angle) => at(angle, offset)), angles.map((angle) => at(angle, offset + 1)), envelope.top)
      return section ? [section] : []
    })
  }
  const layout = resolvePlanLayout(spec)
  return standEdges(spec).flatMap(({ placement, d, top }) => {
    if (top <= SKIN_BOTTOM + 0.5) return []
    const transform = sectionTransform(placement, spec.field)
    const plan = sectionPlan(placement, layout, spec.field)
    const toWorld = (p: [number, number]): Vec3 => applyTransform(transform, [p[0], 0, p[1]])
    const section = skinSection(placement, plan.path(d + offset).map(toWorld), plan.path(d + offset + 1).map(toWorld), top)
    return section ? [section] : []
  })
}

/**
 * The wall of the envelope itself (phase 29): its inner face (seen from the stands), its outer face
 * and the top between them. Empty without an envelope. World coordinates, from the ground up.
 */
export function envelopeWall(spec: SkinSpec): MeshData {
  const out = new TriangleBuilder()
  const envelope = stadiumEnvelope(spec)
  if (envelope && envelope.top > SKIN_BOTTOM + 0.5) {
    const at = (angle: number, offset: number, y: number): Vec3 => {
      const [x, z] = envelopePoint(envelope, angle, offset)
      return [x, y, z]
    }
    for (const { angles } of envelopeSections(envelope, spec.field)) {
      for (let i = 0; i < angles.length - 1; i++) {
        const [from, to] = [angles[i], angles[i + 1]]
        const middle = (from + to) / 2
        for (const [offset, sign] of [[0, -1], [ENVELOPE_THICKNESS, 1]] as const) {
          const edge = cross([0, 1, 0], [at(to, offset, 0)[0] - at(from, offset, 0)[0], 0, at(to, offset, 0)[2] - at(from, offset, 0)[2]])
          const size = Math.hypot(edge[0], edge[2])
          const outward = edge[0] * Math.cos(middle) + edge[2] * Math.sin(middle) > 0 ? sign : -sign
          out.quad(at(from, offset, 0), at(to, offset, 0), at(to, offset, envelope.top), at(from, offset, envelope.top), [(edge[0] / size) * outward, 0, (edge[2] / size) * outward])
        }
        out.quad(at(from, 0, envelope.top), at(to, 0, envelope.top), at(to, ENVELOPE_THICKNESS, envelope.top), at(from, ENVELOPE_THICKNESS, envelope.top), [0, 1, 0])
      }
    }
  }
  return out.build()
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
