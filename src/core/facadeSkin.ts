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

import { facadeProfile } from './catalog/facadeDepth'
import type { WallProfile } from './catalog/types'
import { profileAt, profileDepth } from './catalog/wallProfile'
import { cross, type Vec3 } from './meshBuilder'
import { placementBoxWall } from './boxWall'
import { roofLook } from './catalog/roofs'
import { ALL_PLACEMENTS, BACK_WALL_THICKNESS, roofTopAt, stadiumRoofSpans } from './roofGeometry'
import { samePlacement } from './screens'
import { groundLimit } from './siteCut'
import { STREET_CLEARANCE, streetLevel } from './siteLimits'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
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
  /** Phase 29: the shape of the wall seen from the side (only with a catalogue facade that has one). */
  profile?: SkinProfile
}

export interface SkinProfile {
  form: WallProfile
  /** How far the wall stands out at most (meters). */
  depth: number
  /** Height of the tallest wall of the stadium: every section uses the same one, so their walls meet. */
  height: number
  /** At every point of the outline: the direction to push it out (a little longer at a fold, so both sides meet). */
  miters: Vec3[]
}

/** With the facade, the skin follows its profile. Without it, the plain wall. */
type SkinSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'> & Partial<Pick<StadiumSpec, 'facade' | 'site'>>

/** Where to push every point of an outline (see SkinProfile.miters). `closed`: the last point is the first one. */
export function outlineMiters(normals: readonly Vec3[], closed = false): Vec3[] {
  const n = normals.length
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = normals[i > 0 ? i - 1 : closed ? n - 1 : 0]
    const b = normals[i < n ? i : closed ? 0 : n - 1]
    const sum = [a[0] + b[0], a[2] + b[2]]
    const size = Math.hypot(sum[0], sum[1])
    if (size < 1e-6) return a
    // 1 / cos(half the turn), at most 2.
    const scale = Math.min(2, 2 / size) / size
    return [sum[0] * scale, 0, sum[1] * scale]
  })
}

/** The skin of a stadium, `offset` meters outside its outer walls. */
export function facadeSkin(spec: SkinSpec, offset: number): SkinSection[] {
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const spans = stadiumRoofSpans(tiers, spec.roof, layout)
  const sections: SkinSection[] = []
  // Over a street (phase 32): where the skin passes the lot it can not reach the ground.
  let hangs = false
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
      top = Math.max(top, roofTopAt(span, roofLook(spec.roof), span.dBack))
    }
    d += offset
    if (top <= SKIN_BOTTOM + 0.5) continue
    if (d > groundLimit(placement, layout, spec.field, spec.site) + 1e-6) hangs = true
    const transform = sectionTransform(placement, spec.field)
    // A corner ramp (phase 26): its plan moves the back edge onto the ramp.
    const plan = sectionPlan(placement, layout, spec.field)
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
  // The skin is joined into runs all the way round (catalog/skinRun.ts), so it starts at the same height
  // everywhere: over a street, the whole facade starts at the clearance and the ground floor stays open.
  // A sunken stadium (step 3): the clearance counts from the street.
  const clearance = streetLevel(spec.site) + STREET_CLEARANCE
  if (hangs) for (const section of sections) section.bottom = Math.min(clearance, section.top - 0.5)
  const form = facadeProfile(spec.facade)
  if (form !== 'straight' && sections.length > 0) {
    const height = Math.max(...sections.map((section) => section.top)) - sections[0].bottom
    const depth = profileDepth(form, height)
    for (const section of sections) section.profile = { form, depth, height, miters: outlineMiters(section.normals) }
  }
  return sections
}

/** What skinPoint needs: a section, or several joined (catalog/skinRun.ts). */
export type SkinOutline = Pick<SkinSection, 'points' | 'distances' | 'normals' | 'bottom' | 'profile'>

/** Length of a skin section (meters). */
export function skinLength(section: Pick<SkinSection, 'distances'>): number {
  return section.distances[section.distances.length - 1]
}

/** A point of a skin section `s` meters along it, at height y: position, direction along it, outward normal. */
export function skinPoint(section: SkinOutline, s: number, y: number): { position: Vec3; along: Vec3; normal: Vec3 } {
  const { points, distances, normals, profile } = section
  // The piece of the outline that holds s (binary search).
  let i = 0
  let last = normals.length - 1
  while (i < last) {
    const middle = (i + last) >> 1
    if (distances[middle + 1] < s) i = middle + 1
    else last = middle
  }
  const a = points[i]
  const b = points[i + 1]
  const length = distances[i + 1] - distances[i]
  const t = Math.min(1, Math.max(0, (s - distances[i]) / length))
  const position: Vec3 = [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]
  if (profile) {
    const push = profile.depth * profileAt(profile.form, (y - section.bottom) / profile.height, Math.atan2(position[2], position[0]))
    const [m, n] = [profile.miters[i], profile.miters[i + 1]]
    position[0] += (m[0] + (n[0] - m[0]) * t) * push
    position[2] += (m[2] + (n[2] - m[2]) * t) * push
  }
  return {
    position,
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

/** With a profile, the skin is cut in pieces at most this long and tall (meters), to follow it. */
const PROFILE_STEP = 5

/** The skin as triangles facing out (two per piece of outline; more with a profile). */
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
    const rows = section.profile ? Math.max(1, Math.ceil((top - bottom) / PROFILE_STEP)) : 1
    section.normals.forEach((normal, i) => {
      const facing = cross([points[i + 1][0] - points[i][0], 0, points[i + 1][2] - points[i][2]], [0, 1, 0])
      const forward = facing[0] * normal[0] + facing[2] * normal[2] > 0
      const order = forward ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
      // To the right of someone outside facing the wall: (nz, 0, -nx). Does the outline go that way?
      const rightward = (points[i + 1][0] - points[i][0]) * normal[2] - (points[i + 1][2] - points[i][2]) * normal[0] >= 0 ? 1 : -1
      const span = distances[i + 1] - distances[i]
      const columns = section.profile?.form === 'wavy' ? Math.max(1, Math.ceil(span / PROFILE_STEP)) : 1
      for (let column = 0; column < columns; column++) {
        const u0 = distances[i] + (span * column) / columns
        const u1 = distances[i] + (span * (column + 1)) / columns
        for (let row = 0; row < rows; row++) {
          const h0 = row / rows
          const h1 = (row + 1) / rows
          // Corners: [distance along, height 0..1]. The winding is chosen so the triangles face the normal.
          const quad: [number, number][] = [[u0, h0], [u1, h0], [u1, h1], [u0, h1]]
          for (const k of order) {
            const [u, h] = quad[k]
            const y = bottom + (top - bottom) * h
            const p = section.profile ? skinPoint(section, u, y).position : points[u === distances[i] ? i : i + 1]
            positions.push(p[0], y, p[2])
            normals.push(...normal)
            uvs.push(u, y - bottom)
            heights.push(h)
            crest.push(rightward * (u - length / 2), y - (bottom + top) / 2, crestSize, crestHalf)
          }
        }
      }
    })
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), heights: new Float32Array(heights), crest: new Float32Array(crest) }
}
