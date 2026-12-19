// Phase 44, step 3: the WebGL of the image marquee (one pass, no library).
// The shader is the technique of the "Edge Blur Marquee Hero" reference by Cycloto (docs/referencias-home):
// every pixel finds where it would land on flat rows (warp), reads that card from one big texture
// (the atlas), and near the edges mixes 12 samples for the liquid smear, the blur and the color split.

import { atlasGrid } from './marqueeMath'

const VERT = 'attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }'

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uCard; uniform vec2 uGrid;
uniform vec4 uPos; uniform vec4 uCnt; uniform vec4 uOff;
uniform float uRows; uniform float uPitch; uniform float uStep; uniform float uRadius;
uniform float uBlur; uniform float uStretch; uniform float uSmear; uniform float uRainbow;
uniform float uFade; uniform float uFadeY; uniform float uTime; uniform float uWobble;
uniform float uEdge; uniform float uStart; uniform float uDepth; uniform float uCurve;
uniform sampler2D uTex;
float pick(vec4 v, float r) { return r < 0.5 ? v.x : (r < 1.5 ? v.y : (r < 2.5 ? v.z : v.w)); }
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 card(vec2 q) {
  vec2 c = uRes * 0.5;
  float dy = q.y - c.y;
  float rr = floor(dy / uPitch + uRows * 0.5);
  if (rr < 0.0 || rr > uRows - 1.0) return vec4(0.0);
  float rc = (rr - (uRows - 1.0) * 0.5) * uPitch;
  float r = rr;
  float f = (q.x - c.x) / uStep + pick(uPos, r);
  float s = floor(f + 0.5);
  vec2 l = vec2((f - s) * uStep, dy - rc);
  float a = clamp(0.5 - box(l, uCard * 0.5, uRadius), 0.0, 1.0);
  if (a <= 0.0) return vec4(0.0);
  float cnt = max(pick(uCnt, r), 1.0);
  float idx = floor(mod(s + 0.5, cnt)) + pick(uOff, r);
  float col = floor(mod(idx + 0.5, uGrid.x));
  float row = floor((idx + 0.5) / uGrid.x);
  vec2 uv = clamp(l / uCard + 0.5, 0.002, 0.998);
  vec3 rgb = texture2D(uTex, (vec2(col, row) + uv) / uGrid).rgb;
  return vec4(rgb * a, a);
}
vec2 warp(vec2 d, float k, float e) {
  float e2 = e * e;
  float ny = min(abs(d.y) / max(1.0, uRes.y * 0.5), 1.2);
  float z = 1.0 + uDepth * e2 * k;
  float sy = d.y / (z * (1.0 + uStretch * e2 * k * (0.55 + 0.45 * ny)));
  float sx = d.x * (1.0 - uSmear * e2 * k * 0.35) / z;
  sx += uWobble * e * uCard.x * 0.05 * sin(d.y * 6.0 / uCard.y + uTime * 1.3);
  sy += uWobble * e * uCard.y * 0.03 * sin(d.x * 4.0 / uCard.x - uTime * 1.1);
  return uRes * 0.5 + vec2(sx, sy);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d0 = p - uRes * 0.5;
  float xn = d0.x / uEdge;
  vec2 d = vec2(d0.x, d0.y / (1.0 + uCurve * xn * xn));
  float e = smoothstep(uStart, 1.1, abs(d.x) / uEdge);
  vec4 col;
  if (e < 0.003) {
    col = card(uRes * 0.5 + d);
  } else {
    vec3 acc = vec3(0.0); vec3 ws = vec3(0.0); float aSum = 0.0;
    float dir = d.x < 0.0 ? -1.0 : 1.0;
    for (int i = 0; i < 12; i++) {
      float t = float(i) / 11.0;
      float k = 1.0 + (t - 0.5) * uRainbow * 0.9;
      vec2 j = vec2((t - 0.5) * uBlur * e * 2.0 * dir, (fract(t * 7.13) - 0.5) * uBlur * e * 0.7);
      vec4 sm = card(warp(d + j, k, e));
      vec3 w = vec3(1.0 - smoothstep(0.0, 0.55, t), 1.0 - abs(t - 0.5) * 1.8, smoothstep(0.45, 1.0, t));
      w = mix(vec3(1.0), max(w, 0.0), clamp(uRainbow, 0.0, 1.0));
      acc += sm.rgb * w; ws += w; aSum += sm.a;
    }
    col = vec4(acc / max(ws, vec3(0.0001)), aSum / 12.0);
  }
  float fx = p.x / uRes.x;
  float fy = p.y / uRes.y;
  float fd = max(uFade, 0.0001);
  float fe = max(uFadeY, 0.0001);
  col *= smoothstep(0.0, fd, fx) * smoothstep(0.0, fd, 1.0 - fx);
  col *= smoothstep(0.0, fe, fy) * smoothstep(0.0, fe, 1.0 - fy);
  gl_FragColor = col;
}
`

const UNIFORMS = [
  'uRes', 'uCard', 'uGrid', 'uPos', 'uCnt', 'uOff', 'uRows', 'uPitch', 'uStep', 'uRadius',
  'uBlur', 'uStretch', 'uSmear', 'uRainbow', 'uFade', 'uFadeY', 'uTime', 'uWobble', 'uEdge',
  'uStart', 'uDepth', 'uCurve', 'uTex',
] as const

export interface MarqueeGl {
  gl: WebGLRenderingContext
  prog: WebGLProgram
  vs: WebGLShader
  fs: WebGLShader
  buf: WebGLBuffer
  tex: WebGLTexture
  u: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>
  maxTex: number
}

/** What one frame needs (sizes already in device pixels). */
export interface MarqueeFrame {
  width: number
  height: number
  cardWidth: number
  cardHeight: number
  step: number
  pitch: number
  radius: number
  rows: number
  /** Which card of each row sits in the middle (up to 3 rows). */
  pos: readonly number[]
  counts: readonly number[]
  offsets: readonly number[]
  grid: { cols: number; rows: number }
  look: {
    blur: number
    stretch: number
    depth: number
    curve: number
    smear: number
    rainbow: number
    sideFade: number
    edgeFade: number
    wobble: number
    edge: number
    sharp: number
  }
  time: number
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/** Frees what the GPU holds for the marquee (also with missing parts, when setup failed). */
export function freeMarqueeGl(gl: WebGLRenderingContext, parts: Partial<Omit<MarqueeGl, 'gl' | 'u' | 'maxTex'>>): void {
  if (gl.isContextLost()) return
  gl.useProgram(null)
  if (parts.prog) {
    if (parts.vs) gl.detachShader(parts.prog, parts.vs)
    if (parts.fs) gl.detachShader(parts.prog, parts.fs)
    gl.deleteProgram(parts.prog)
  }
  if (parts.vs) gl.deleteShader(parts.vs)
  if (parts.fs) gl.deleteShader(parts.fs)
  if (parts.buf) gl.deleteBuffer(parts.buf)
  if (parts.tex) gl.deleteTexture(parts.tex)
}

/** Sets up WebGL on the canvas, or null when it is not available (the simple version is shown). */
export function initMarqueeGl(canvas: HTMLCanvasElement): MarqueeGl | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return null
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
  const prog = vs && fs ? gl.createProgram() : null
  if (!vs || !fs || !prog) {
    freeMarqueeGl(gl, { vs: vs ?? undefined, fs: fs ?? undefined, prog: prog ?? undefined })
    return null
  }
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    freeMarqueeGl(gl, { vs, fs, prog })
    return null
  }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  const tex = gl.createTexture()
  if (!buf || !tex) {
    freeMarqueeGl(gl, { vs, fs, prog, buf: buf ?? undefined, tex: tex ?? undefined })
    return null
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(prog, name)])) as MarqueeGl['u']
  const maxTex = Math.min(4096, (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 2048)
  return { gl, prog, vs, fs, buf, tex, u, maxTex }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Packs every picture, cropped to the card shape ("cover"), into one canvas: the atlas. */
export async function buildAtlas(srcs: readonly string[], ratio: number, maxTex: number) {
  const { cols, rows } = atlasGrid(srcs.length)
  let cw = Math.min(720, Math.floor(maxTex / cols))
  let ch = Math.round(cw / ratio)
  if (ch * rows > maxTex) {
    ch = Math.floor(maxTex / rows)
    cw = Math.round(ch * ratio)
  }
  const canvas = document.createElement('canvas')
  canvas.width = cols * cw
  canvas.height = rows * ch
  const ctx = canvas.getContext('2d')
  const images = await Promise.all(srcs.map(loadImage))
  if (!ctx) return null
  images.forEach((img, i) => {
    const x = (i % cols) * cw
    const y = Math.floor(i / cols) * ch
    if (!img || !img.naturalWidth) {
      ctx.fillStyle = '#202228'
      ctx.fillRect(x, y, cw, ch)
      return
    }
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight)
    const w = img.naturalWidth * s
    const h = img.naturalHeight * s
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, cw, ch)
    ctx.clip()
    ctx.drawImage(img, x + (cw - w) / 2, y + (ch - h) / 2, w, h)
    ctx.restore()
  })
  return { canvas, cols, rows }
}

/** Sends the atlas to the GPU. */
export function uploadAtlas(state: MarqueeGl, canvas: HTMLCanvasElement): void {
  const { gl } = state
  gl.bindTexture(gl.TEXTURE_2D, state.tex)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
}

/** Draws one frame. */
export function drawMarquee(state: MarqueeGl, frame: MarqueeFrame): void {
  const { gl, u } = state
  const { look } = frame
  gl.viewport(0, 0, frame.width, frame.height)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform2f(u.uRes, frame.width, frame.height)
  gl.uniform2f(u.uCard, frame.cardWidth, frame.cardHeight)
  gl.uniform2f(u.uGrid, frame.grid.cols, frame.grid.rows)
  gl.uniform4f(u.uPos, frame.pos[0] ?? 0, frame.pos[1] ?? 0, frame.pos[2] ?? 0, 0)
  gl.uniform4f(u.uCnt, frame.counts[0] || 1, frame.counts[1] || 1, frame.counts[2] || 1, 1)
  gl.uniform4f(u.uOff, frame.offsets[0] || 0, frame.offsets[1] || 0, frame.offsets[2] || 0, 0)
  gl.uniform1f(u.uRows, frame.rows)
  gl.uniform1f(u.uPitch, frame.pitch)
  gl.uniform1f(u.uStep, frame.step)
  gl.uniform1f(u.uRadius, Math.min(frame.radius, frame.cardWidth / 2, frame.cardHeight / 2))
  gl.uniform1f(u.uBlur, look.blur)
  gl.uniform1f(u.uStretch, look.stretch)
  gl.uniform1f(u.uDepth, look.depth)
  gl.uniform1f(u.uCurve, look.curve)
  gl.uniform1f(u.uSmear, look.smear)
  gl.uniform1f(u.uRainbow, look.rainbow)
  gl.uniform1f(u.uFade, look.sideFade)
  gl.uniform1f(u.uFadeY, look.edgeFade)
  gl.uniform1f(u.uTime, frame.time)
  gl.uniform1f(u.uWobble, look.wobble)
  gl.uniform1f(u.uEdge, look.edge)
  gl.uniform1f(u.uStart, look.sharp)
  gl.uniform1i(u.uTex, 0)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}
