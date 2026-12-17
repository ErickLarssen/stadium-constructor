// The geometry and the material of the trees (phase 34, step 3), from core/treeShape.ts. One
// geometry per species (wood tubes and leaf cards, merged, with vertex colors) and a simple one for
// the far trees; all of them share one material, whose picture is drawn here by code:
//   top-left   a cluster of small leaves on a transparent background (the round and narrow crowns)
//   top-right  a palm frond (a rib and its leaflets)
//   bottom     a solid white strip, for the wood and the far trees (their vertex colors show)
// The cards are cut out where the picture is transparent (alphaTest) and seen from both sides.

import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, IcosahedronGeometry, MeshLambertMaterial, SRGBColorSpace } from 'three'
import { branchSides, type TreeShape, TREE_SPECIES, type TreeSpecies, treeShape, type Vec3 } from '../core/treeShape'

/** Bark of each species (a look). */
const BARK: Record<TreeSpecies, string> = { broad: '#5b4632', slender: '#6a5440', palm: '#8a7a62' }
/** Leaves of the far trees (a look). */
const FAR_LEAVES: Record<TreeSpecies, string> = { broad: '#44702f', slender: '#3f6a2c', palm: '#5c7d36' }

/** Where each part of the picture is, in UV (u0, v0, u1, v1). */
const LEAVES_UV = [0, 0.125, 0.5, 1]
const FROND_UV = [0.5, 0.125, 1, 1]
const SOLID_UV: [number, number] = [0.5, 0.06]

/** The picture of the leaves, drawn once with a fixed sequence (so it looks the same every time). */
function drawLeaves(): HTMLCanvasElement {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const greens = ['#2f5a22', '#3b6b2a', '#4a7d33', '#5a8e3c', '#365f26', '#6b9a45']
  const leaf = (x: number, y: number, length: number, angle: number, color: string) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(0, 0, length, length * 0.42, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // The cluster: in the top-left 128 x 224 (canvas y grows down, the strip is at the bottom).
  const cx = 64
  const cy = 112
  for (let k = 0; k < 420; k++) {
    const a = random() * Math.PI * 2
    // Denser in the middle, thinning out to the edge.
    const r = Math.sqrt(random()) * 58
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r * 1.6
    const light = 1 - r / 70 + (Math.sin(a) < 0 ? 0.15 : 0)
    leaf(x, y, 5 + random() * 4, random() * Math.PI, greens[Math.min(greens.length - 1, Math.floor(random() * 3 + light * 3))])
  }
  // The frond: a rib down the middle of the top-right 128 x 224 and leaflets on both sides.
  ctx.strokeStyle = '#6d7a3a'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(192, 4)
  ctx.lineTo(192, 220)
  ctx.stroke()
  for (let y = 8; y < 218; y += 5) {
    const reach = 58 * Math.sin((Math.PI * (y + 10)) / 240)
    for (const side of [-1, 1]) {
      ctx.strokeStyle = greens[1 + Math.floor(random() * 3)]
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(192, y)
      ctx.lineTo(192 + side * reach, y + 10 + random() * 4)
      ctx.stroke()
    }
  }
  // The solid strip.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 226, size, size - 226)
  return canvas
}

/** The material of every tree: the leaf picture, cut out, lit from both sides as if facing out of the crown. */
export function createTreeMaterial(): MeshLambertMaterial {
  const texture = new CanvasTexture(drawLeaves())
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const material = new MeshLambertMaterial({ map: texture, vertexColors: true, alphaTest: 0.5, side: DoubleSide })
  // The leaf normals point out of the crown on both faces of a card, so the back face is not darkened.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('normal *= faceDirection;', '')
  }
  return material
}

/** Gathers vertices, normals, UVs and colors of triangles, then makes a geometry. */
class Builder {
  positions: number[] = []
  normals: number[] = []
  uvs: number[] = []
  colors: number[] = []
  vertex(p: Vec3, n: Vec3, uv: [number, number], c: Color) {
    this.positions.push(...p)
    this.normals.push(...n)
    this.uvs.push(...uv)
    this.colors.push(c.r, c.g, c.b)
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3))
    return g
  }
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const along = (p: Vec3, a: Vec3, s: number, b: Vec3, t: number): Vec3 => [p[0] + a[0] * s + b[0] * t, p[1] + a[1] * s + b[1] * t, p[2] + a[2] * s + b[2] * t]

/** The geometry of a detailed tree of the species, at height 1. */
export function detailedTreeGeometry(species: TreeSpecies): BufferGeometry {
  const shape: TreeShape = treeShape(species)
  const b = new Builder()
  const bark = new Color(BARK[species])
  const white = new Color('#ffffff')
  for (const br of shape.branches) {
    const axis = unit(sub(br.to, br.from))
    const side = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const other = cross(axis, side)
    const n = branchSides(br.r0)
    const ring = (k: number): Vec3 => {
      const a = (k / n) * Math.PI * 2
      return along([0, 0, 0], side, Math.cos(a), other, Math.sin(a))
    }
    for (let k = 0; k < n; k++) {
      const d0 = ring(k)
      const d1 = ring(k + 1)
      const a0 = along(br.from, d0, br.r0, d0, 0)
      const a1 = along(br.from, d1, br.r0, d1, 0)
      const c0 = along(br.to, d0, br.r1, d0, 0)
      const c1 = along(br.to, d1, br.r1, d1, 0)
      for (const [p, d] of [[a0, d0], [a1, d1], [c1, d1], [a0, d0], [c1, d1], [c0, d0]] as [Vec3, Vec3][]) b.vertex(p, d, SOLID_UV, bark)
    }
  }
  for (const card of shape.cards) {
    const [u0, v0, u1, v1] = card.picture === 'leaves' ? LEAVES_UV : FROND_UV
    const corner = (s: number, t: number) => along(card.at, card.u, s, card.v, t)
    // Lit as if facing out of the crown, tilted up a little.
    const normal = (p: Vec3) => {
      const out = unit(sub(p, shape.crown))
      return unit([out[0], out[1] + 0.6, out[2]])
    }
    const q: [Vec3, [number, number]][] = [
      [corner(-1, -1), [u0, v0]],
      [corner(1, -1), [u1, v0]],
      [corner(1, 1), [u1, v1]],
      [corner(-1, 1), [u0, v1]],
    ]
    for (const i of [0, 1, 2, 0, 2, 3]) b.vertex(q[i][0], normal(q[i][0]), q[i][1], white)
  }
  return b.geometry()
}

/** The geometry of a far tree: a thin trunk and a rough ball (or, for palms, a flat tuft), at height 1. */
export function simpleTreeGeometry(species: TreeSpecies): BufferGeometry {
  const radius = TREE_SPECIES[species].crownRatio / 2
  const palm = species === 'palm'
  const crownY = palm ? 0.88 : 0.66
  const crownHalf = palm ? 0.12 : 0.33
  const b = new Builder()
  const bark = new Color(BARK[species])
  const leaves = new Color(FAR_LEAVES[species])
  const trunkTop = crownY
  const r = palm ? 0.025 : 0.03
  for (let k = 0; k < 4; k++) {
    const a0 = (k / 4) * Math.PI * 2
    const a1 = ((k + 1) / 4) * Math.PI * 2
    const d0: Vec3 = [Math.cos(a0), 0, Math.sin(a0)]
    const d1: Vec3 = [Math.cos(a1), 0, Math.sin(a1)]
    const p = (d: Vec3, y: number): Vec3 => [d[0] * r, y, d[2] * r]
    for (const [pt, d] of [[p(d0, 0), d0], [p(d1, 0), d1], [p(d1, trunkTop), d1], [p(d0, 0), d0], [p(d1, trunkTop), d1], [p(d0, trunkTop), d0]] as [Vec3, Vec3][]) b.vertex(pt, d, SOLID_UV, bark)
  }
  const ball = new IcosahedronGeometry(1, 0).toNonIndexed()
  const pos = ball.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const v: Vec3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    b.vertex([v[0] * radius, crownY + v[1] * crownHalf, v[2] * radius], unit(v), SOLID_UV, leaves)
  }
  ball.dispose()
  return b.geometry()
}
