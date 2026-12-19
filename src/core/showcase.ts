// Phase 44, step 4: the stadium of the home page, as plain data for a light 3D scene.
// It reuses the real generator (the same functions the builder draws with), for one template,
// without crowd, city, cuts or textures: concrete (stands and roof), facade skin and the seats.
// Pure: no React, no three.js. Also the numbers the home shows, all taken from the code.

import { FACADES } from './catalog/facades'
import { roofLook } from './catalog/roofs'
import { ROOF_ENTRIES } from './catalog/roofEntries'
import { STYLE_ENTRIES } from './catalog/stylePreviews'
import { computeCapacity } from './capacity'
import { buildFacadePieces } from './facadeStyles'
import { skinMesh } from './facadeSkin'
import { type MeshData, mergeMeshData } from './meshBuilder'
import { buildSectionRoofParts, stadiumRoofSpans } from './roofGeometry'
import { roofWarp } from './roofShape'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { outward, stadiumSeats } from './seatWalk'
import type { StadiumSpec } from './spec'
import { buildSectionStandParts, type PlacementTransform, sectionTransform } from './standGeometry'
import { createFromTemplate, STADIUM_TEMPLATES, type TemplateId } from './templates'
import { resolveTiers, tierAt } from './tierLayout'

/** The template shown on the home: roofs only over the sides, so the seats show from above (a look). */
export const SHOWCASE_TEMPLATE: TemplateId = 'olympic'

export interface ShowcaseStadium {
  /** Steps, walls and roof, in world coordinates. */
  concrete: MeshData
  /** The facade skin (empty when the stadium has none). */
  facade: MeshData
  /** One seat each: x, y, z of the seat, then the angle (radians, around Y) that turns it to the field. */
  seats: Float32Array
  /** Half the size of the stadium seen from above (m), to frame the camera. */
  radius: number
  /** Height of its highest point (m). */
  height: number
  /** Size of the grass (m): length along X, width along Z (the field plus its run-off). */
  pitch: [number, number]
}

/** A mesh moved from a section's local frame to the world (rotation around Y, then the move). */
export function placeMesh(data: MeshData, transform: PlacementTransform): MeshData {
  const cos = Math.cos(transform.rotationY)
  const sin = Math.sin(transform.rotationY)
  const [px, py, pz] = transform.position
  const positions = new Float32Array(data.positions.length)
  const normals = new Float32Array(data.normals.length)
  for (let i = 0; i < data.positions.length; i += 3) {
    const x = data.positions[i]
    const z = data.positions[i + 2]
    positions[i] = x * cos + z * sin + px
    positions[i + 1] = data.positions[i + 1] + py
    positions[i + 2] = -x * sin + z * cos + pz
    const nx = data.normals[i]
    const nz = data.normals[i + 2]
    normals[i] = nx * cos + nz * sin
    normals[i + 1] = data.normals[i + 1]
    normals[i + 2] = -nx * sin + nz * cos
  }
  return { positions, normals }
}

/** The scene data of a stadium (any spec; the home uses SHOWCASE_TEMPLATE). */
export function showcaseStadium(spec: StadiumSpec): ShowcaseStadium {
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const parts: MeshData[] = []

  // Stands: every built section, as the tier is at that place (no box band, vomitories or tunnel cuts).
  for (const tier of tiers) {
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      const own = tierAt(tier, section.placement)
      const stand = buildSectionStandParts(section.placement, { ...own, boxBand: undefined }, spec.field, layout)
      const transform = sectionTransform(section.placement, spec.field)
      for (const part of [stand.steps, stand.frontWall, stand.backWall]) parts.push(placeMesh(part, transform))
    }
  }

  // Roof: slab, back wall and frame of every roofed section (no structure, textures or colors).
  const look = roofLook(spec.roof)
  const warp = roofWarp(spec)
  for (const { placement, span } of stadiumRoofSpans(tiers, spec.roof, layout)) {
    const roof = buildSectionRoofParts(placement, span, spec.field, layout, look, warp)
    const transform = sectionTransform(placement, spec.field)
    for (const part of [roof.slab, roof.backWall, roof.frame]) if (part.positions.length > 0) parts.push(placeMesh(part, transform))
  }
  const concrete = mergeMeshData(parts)

  // Facade: the skin only (already in world coordinates).
  const skin = buildFacadePieces(spec).sections
  const facade: MeshData = skin.length > 0 ? (({ positions, normals }) => ({ positions, normals }))(skinMesh(skin)) : { positions: new Float32Array(0), normals: new Float32Array(0) }

  // Seats: the same list the seat walk uses, which is the list the builder draws.
  const list = stadiumSeats(spec).seats
  const seats = new Float32Array(list.length * 4)
  list.forEach((seat, i) => {
    const [ox, oz] = outward(seat.position, spec.field)
    seats.set([seat.position[0], seat.position[1], seat.position[2], Math.atan2(ox, oz)], i * 4)
  })

  let radius = 0
  let height = 0
  for (const mesh of [concrete, facade]) {
    for (let i = 0; i < mesh.positions.length; i += 3) {
      radius = Math.max(radius, Math.hypot(mesh.positions[i], mesh.positions[i + 2]))
      height = Math.max(height, mesh.positions[i + 1])
    }
  }
  // The grass: the field and the run-off around it (a look: 6 m and 4 m).
  const pitch: [number, number] = [spec.field.length + 12, spec.field.width + 8]
  return { concrete, facade, seats, radius, height, pitch }
}

/** The numbers of the home, all counted from the code (never typed by hand). */
export interface HomeFacts {
  templates: number
  /** Facades and roofs as the builder's galleries list them (the styles of before plus the catalogue). */
  facades: number
  roofs: number
  /** Capacity of the biggest template, and its name. */
  biggest: { name: string; capacity: number }
  /** The template shown in 3D: its name and capacity. */
  shown: { name: string; capacity: number }
}

export function homeFacts(): HomeFacts {
  const capacities = STADIUM_TEMPLATES.map((template) => ({ name: template.name, capacity: computeCapacity(createFromTemplate(template.id)) }))
  const biggest = capacities.reduce((top, next) => (next.capacity > top.capacity ? next : top))
  const shown = capacities[STADIUM_TEMPLATES.findIndex((template) => template.id === SHOWCASE_TEMPLATE)]
  return { templates: STADIUM_TEMPLATES.length, facades: STYLE_ENTRIES.length + FACADES.length, roofs: ROOF_ENTRIES.length, biggest, shown }
}
