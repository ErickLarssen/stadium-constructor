// Phase 44, step 4: the 3D stadium of the home, drawn with three.js directly (no React, no stores).
// The scene is drawn grey into a hidden picture, then a second pass "prints" it as a monochrome
// dither, like the "Asteroid Belt Planet" reference (docs/referencias-home, POST_FRAG).

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { MeshData } from '../../core/meshBuilder'
import type { ShowcaseStadium } from '../../core/showcase'
import { cameraDistance } from './showcaseMath'

/** Lens of the camera (degrees): narrow, so the stadium looks like a model (a look). */
const FOV = 28
/** How high the camera looks from (degrees above the horizon), and how far the pointer tilts it (a look). */
const ELEVATION = 40
const TILT = 7
const SWAY = 10
/** Size of a dither grain (CSS px) and the number of tones of the print (a look). */
const GRAIN = 1.25
const LEVELS = 4

const POST_VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }'

const POST_FRAG = `
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uCell;
uniform float uLevels;
uniform vec3 uInk;
uniform vec3 uBg;
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  float L = texture2D(uScene, (cell + 0.5) * uCell / uRes).r;
  float thr = mix(ign(cell), hash12(cell), 0.45);
  float n = uLevels - 1.0;
  float v = clamp(floor(L * n + thr) / n, 0.0, 1.0);
  gl_FragColor = vec4(mix(uBg, uInk, v), 1.0);
}
`

function geometryOf(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 3))
  geometry.computeBoundingSphere()
  return geometry
}

export interface ShowcaseView {
  width: number
  height: number
  /** Turn of the stadium (radians). */
  turn: number
  /** Pointer tilt, -1..1 on both axes. */
  tilt: [number, number]
  /** Moves the stadium to the right of the screen by this share of the width (0 = centered). */
  shift: number
}

export interface ShowcaseScene {
  render: (view: ShowcaseView) => void
  dispose: () => void
}

/** Builds the scene on the canvas, or null when WebGL is not available. */
export function createShowcaseScene(canvas: HTMLCanvasElement, stadium: ShowcaseStadium, colors: { ink: string; background: string }, pixelRatio: number): ShowcaseScene | null {
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' })
  } catch {
    return null
  }
  renderer.setPixelRatio(pixelRatio)

  // ---- the stadium, in shades of grey (only the brightness matters: the print colors it) ----
  const scene = new Scene()
  scene.background = new Color(0x000000)
  const model = new Group()
  scene.add(model)

  const geometries: BufferGeometry[] = []
  const materials: MeshLambertMaterial[] = []
  const add = (geometry: BufferGeometry, grey: number, doubleSide = false) => {
    const material = new MeshLambertMaterial({ color: new Color(grey, grey, grey), side: doubleSide ? DoubleSide : undefined })
    geometries.push(geometry)
    materials.push(material)
    return material
  }

  const concrete = geometryOf(stadium.concrete)
  model.add(new Mesh(concrete, add(concrete, 0.85, true)))
  if (stadium.facade.positions.length > 0) {
    const facade = geometryOf(stadium.facade)
    model.add(new Mesh(facade, add(facade, 0.9, true)))
  }

  // The pitch (no ground around it: the stadium floats on the page, like a printed model).
  const pitch = new PlaneGeometry(stadium.pitch[0], stadium.pitch[1]).rotateX(-Math.PI / 2)
  model.add(new Mesh(pitch, add(pitch, 0.38)))

  // Seats: one instanced box per seat (CLAUDE.md: repeated objects are always instanced).
  const seatBox = new BoxGeometry(0.46, 0.42, 0.4).translate(0, 0.21, 0)
  const count = stadium.seats.length / 4
  const seats = new InstancedMesh(seatBox, add(seatBox, 0.22), count)
  const matrix = new Matrix4()
  const turn = new Matrix4()
  for (let i = 0; i < count; i++) {
    const s = stadium.seats
    matrix.makeTranslation(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]).multiply(turn.makeRotationY(s[i * 4 + 3]))
    seats.setMatrixAt(i, matrix)
  }
  seats.instanceMatrix.needsUpdate = true
  seats.computeBoundingSphere()
  model.add(seats)

  scene.add(new HemisphereLight(0xffffff, 0x222222, 1.3))
  const sun = new DirectionalLight(0xffffff, 2.2)
  sun.position.set(-0.6, 1, 0.45)
  scene.add(sun)

  const camera = new PerspectiveCamera(FOV, 1, 1, stadium.radius * 20)

  // ---- the print pass ----
  const target = new WebGLRenderTarget(1, 1)
  const post = new ShaderMaterial({
    vertexShader: POST_VERT,
    fragmentShader: POST_FRAG,
    uniforms: {
      uScene: { value: target.texture },
      uRes: { value: new Vector2(1, 1) },
      uCell: { value: GRAIN * pixelRatio },
      uLevels: { value: LEVELS },
      // The shader writes these as they are, so they stay in sRGB (three.js keeps colors linear).
      uInk: { value: new Color(colors.ink).convertLinearToSRGB() },
      uBg: { value: new Color(colors.background).convertLinearToSRGB() },
    },
    depthTest: false,
    depthWrite: false,
  })
  const quad = new PlaneGeometry(2, 2)
  const postScene = new Scene()
  postScene.add(new Mesh(quad, post))
  const postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  let size = { width: 0, height: 0 }
  const render = (view: ShowcaseView) => {
    const width = Math.max(1, Math.round(view.width))
    const height = Math.max(1, Math.round(view.height))
    if (width !== size.width || height !== size.height) {
      size = { width, height }
      renderer.setSize(width, height, false)
      target.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio))
      post.uniforms.uRes.value.set(width * pixelRatio, height * pixelRatio)
    }
    model.rotation.y = view.turn
    const aspect = width / height
    const distance = cameraDistance(stadium.radius, stadium.height, FOV, aspect * (1 - Math.abs(view.shift) * 2))
    const elevation = ((ELEVATION + view.tilt[1] * TILT) * Math.PI) / 180
    const azimuth = (view.tilt[0] * SWAY * Math.PI) / 180
    camera.aspect = aspect
    camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * distance, Math.sin(elevation) * distance, Math.cos(azimuth) * Math.cos(elevation) * distance)
    camera.lookAt(0, stadium.height * 0.25, 0)
    // Lens shift: the stadium moves to the side without turning the camera.
    camera.setViewOffset(width, height, -view.shift * width, 0, width, height)
    camera.updateProjectionMatrix()

    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(postScene, postCamera)
  }

  const dispose = () => {
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
    seats.dispose()
    quad.dispose()
    post.dispose()
    target.dispose()
    renderer.dispose()
  }

  return { render, dispose }
}
