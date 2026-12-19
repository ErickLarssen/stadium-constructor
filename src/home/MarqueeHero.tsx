// Phase 44, step 3: the opening of the home. Three endless rows of stadium pictures drift sideways,
// clear in the middle and melting at the edges (WebGL, marquee/marqueeGl.ts); the text sits in the
// middle on a soft blurred panel. Visual and technique from the "Edge Blur Marquee Hero" reference
// (docs/referencias-home), rewritten with this project's own CSS (home.css), without Tailwind.
// Without WebGL: plain rows moved with CSS. With reduced motion: still. Off screen or in a hidden
// tab: paused. Drag a row (or swipe it) to move it; the arrow keys push the rows.

import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { buildAtlas, drawMarquee, freeMarqueeGl, initMarqueeGl, type MarqueeGl, uploadAtlas } from './marquee/marqueeGl'
import { clamp, easeSpeed, edgeSpan, flatCopies, flatRowX, flingSpeed, rowAt, rowShift, SMALL_WIDTH } from './marquee/marqueeMath'
import { useOnScreen, useReducedMotion } from './motion'

export interface MarqueeImage {
  src: string
  alt: string
}

/** Three rows; the middle one goes the other way. */
const ROWS = 3
const DIRECTIONS = [-1, 1, -1]
/** Drift speed in px per second (a look). */
const SPEED = 36
/** Card size and spacing in px, on a desktop and on a phone (a look). */
const CARD = { width: 360, height: 270, gap: 28, radius: 18 }
const PHONE_CARD = { width: 170, height: 130, gap: 17, radius: 12 }
/** The melt at the edges (fractions; blur in px). Same idea as the reference, a bit calmer (a look). */
const LOOK = { sharp: 0.52, curve: 0.9, depth: 0.7, blur: 18, stretch: 1.4, smear: 0.55, rainbow: 0.45, wobble: 0.2, sideFade: 0.04, edgeFade: 0.06 }
/** Where each row starts (which card is in the middle). */
const START = [0.15, 0.55, 0.35]
/** Sharpness of the canvas: at most 1.5 device pixels per pixel (CLAUDE.md, performance). */
const MAX_DPR = 1.5

export default function MarqueeHero({ images, label, children }: { images: readonly MarqueeImage[]; label: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onScreen = useOnScreen(rootRef)

  // Each picture once in the atlas; every row shows all of them, starting at a different one (rowShift).
  const n = Math.max(1, images.length)
  const counts = [n, n, n]
  const offsets = [0, 0, 0]
  const sources = images.map((image) => image.src)
  const sourceKey = sources.join('|')

  // ---- size ----
  const [size, setSize] = useState({ w: 1200, h: 760 })
  useEffect(() => {
    const element = rootRef.current
    if (!element) return
    const read = () => {
      const rect = element.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setSize({ w: rect.width, h: rect.height })
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  // On phones the cards grow with the screen height, so the three rows fill a tall screen (a look).
  const phoneHeight = clamp(Math.round((size.h * 0.86) / ROWS - PHONE_CARD.gap), PHONE_CARD.height, 230)
  const card = size.w < SMALL_WIDTH ? { ...PHONE_CARD, height: phoneHeight, width: Math.round((phoneHeight * PHONE_CARD.width) / PHONE_CARD.height) } : CARD
  const step = card.width + card.gap
  const pitch = card.height + card.gap
  const ratio = Math.round((card.width / card.height) * 50) / 50

  // ---- motion state (refs: nothing re-renders per frame) ----
  const pos = useRef(START.map((start, r) => start + rowShift(images.length, r, ROWS)))
  const speed = useRef([0, 0, 0])
  const drag = useRef({ active: false, row: 0, x: 0, start: 0, lastX: 0, lastT: 0, v: 0 })
  const [dragging, setDragging] = useState(false)

  // ---- WebGL: null = not tried yet, false = not available (simple version) ----
  const [glOk, setGlOk] = useState<boolean | null>(null)
  const glRef = useRef<MarqueeGl | null>(null)
  const gridRef = useRef<{ cols: number; rows: number } | null>(null)
  const dirty = useRef(true)
  const flatRows = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const state = initMarqueeGl(canvas)
    glRef.current = state
    setGlOk(state !== null)
    if (!state) return
    const onLost = (event: Event) => {
      event.preventDefault()
      glRef.current = null
      setGlOk(false)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      freeMarqueeGl(state.gl, state)
      glRef.current = null
    }
  }, [])

  // The atlas (every picture in one texture), made again when the pictures or the card shape change.
  useEffect(() => {
    const state = glRef.current
    if (!glOk || !state || sources.length === 0) return
    let cancelled = false
    void buildAtlas(sources, ratio, state.maxTex).then((atlas) => {
      if (cancelled || !atlas || !glRef.current) return
      try {
        uploadAtlas(state, atlas.canvas)
      } catch {
        setGlOk(false)
        return
      }
      gridRef.current = { cols: atlas.cols, rows: atlas.rows }
      dirty.current = true
    })
    return () => {
      cancelled = true
    }
    // sources is rebuilt every render; sourceKey stands for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glOk, sourceKey, ratio])

  // Everything the frame loop reads, refreshed on every render.
  const params = { w: size.w, h: size.h, card, step, pitch, counts, offsets, moving: !reduced }
  const paramsRef = useRef(params)
  useLayoutEffect(() => {
    paramsRef.current = params
    dirty.current = true
  })

  // ---- frame loop: runs only while on screen ----
  useEffect(() => {
    if (glOk === null) return
    let frame = 0
    let last = 0
    let alive = true
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)

    const draw = (time: number): boolean => {
      const p = paramsRef.current
      if (glOk === false) {
        for (let r = 0; r < ROWS; r++) {
          const row = flatRows.current[r]
          if (row) row.style.transform = `translateX(${flatRowX(p.w, p.card.width, p.step, pos.current[r], p.counts[r]).toFixed(2)}px)`
        }
        return true
      }
      const state = glRef.current
      const grid = gridRef.current
      const canvas = canvasRef.current
      if (!state || !grid || !canvas) return false
      const width = Math.max(1, Math.round(p.w * dpr))
      const height = Math.max(1, Math.round(p.h * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      drawMarquee(state, {
        width,
        height,
        cardWidth: p.card.width * dpr,
        cardHeight: p.card.height * dpr,
        step: p.step * dpr,
        pitch: p.pitch * dpr,
        radius: p.card.radius * dpr,
        rows: ROWS,
        pos: pos.current,
        counts: p.counts,
        offsets: p.offsets,
        grid,
        look: {
          ...LOOK,
          blur: LOOK.blur * dpr,
          wobble: p.moving ? LOOK.wobble : 0,
          edge: edgeSpan(p.w) * dpr,
          sharp: clamp(LOOK.sharp, 0, 0.95),
        },
        time: time / 1000,
      })
      return true
    }

    const advance = (time: number): boolean => {
      const p = paramsRef.current
      const seconds = last ? Math.min(0.05, (time - last) / 1000) : 0
      last = time
      let moved = false
      for (let r = 0; r < ROWS; r++) {
        if (drag.current.active && drag.current.row === r) continue
        const target = p.moving ? (-DIRECTIONS[r] * SPEED) / Math.max(1, p.step) : 0
        speed.current[r] = easeSpeed(speed.current[r], target, seconds)
        if (Math.abs(speed.current[r]) > 1e-5) {
          pos.current[r] += speed.current[r] * seconds
          moved = true
        }
      }
      return moved || drag.current.active
    }

    const loop = (time: number) => {
      if (!alive) return
      const moved = advance(time)
      if ((moved || dirty.current || paramsRef.current.moving) && draw(time)) dirty.current = false
      frame = requestAnimationFrame(loop)
    }
    // Off screen (or a hidden tab): one frame when something changes, retried until the pictures load.
    const still = () => {
      if (!alive) return
      if (dirty.current && draw(performance.now())) dirty.current = false
      frame = requestAnimationFrame(still)
    }
    frame = requestAnimationFrame(onScreen ? loop : still)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [glOk, onScreen])

  // ---- drag or swipe a row (on phones the page still scrolls up and down) ----
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('a, button')) return
    const rect = event.currentTarget.getBoundingClientRect()
    const row = rowAt(event.clientY - rect.top - rect.height / 2, pitch, ROWS)
    const now = performance.now()
    drag.current = { active: true, row, x: event.clientX, start: pos.current[row], lastX: event.clientX, lastT: now, v: 0 }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.active) return
    const now = performance.now()
    d.v = d.v * 0.4 + ((event.clientX - d.lastX) / Math.max(1, now - d.lastT)) * 0.6
    d.lastX = event.clientX
    d.lastT = now
    pos.current[d.row] = d.start - (event.clientX - d.x) / step
    dirty.current = true
  }
  const onPointerUp = () => {
    const d = drag.current
    if (!d.active) return
    // Let go: the row keeps the swipe speed, then eases back to its drift.
    const stale = performance.now() - d.lastT > 80
    speed.current[d.row] = stale ? 0 : flingSpeed(d.v, step)
    d.active = false
    setDragging(false)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if ((event.target as HTMLElement).closest('a, button')) return
    event.preventDefault()
    const push = event.key === 'ArrowRight' ? -4 : 4
    for (let r = 0; r < ROWS; r++) speed.current[r] += push
    dirty.current = true
  }

  const flat = glOk === false
  const uniqueAlts = [...new Set(images.map((image) => image.alt))]

  return (
    <div
      ref={rootRef}
      className={dragging ? 'marquee marquee--dragging' : 'marquee'}
      role="region"
      aria-roledescription="letreiro de imagens"
      aria-label={label}
      aria-describedby={hintId}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <canvas ref={canvasRef} className="marquee__canvas" aria-hidden="true" hidden={flat} />

      {flat && (
        <div className="marquee__flat" aria-hidden="true">
          {counts.map((_, r) => {
            const copies = flatCopies(size.w, step, n)
            const top = size.h / 2 + (r - (ROWS - 1) / 2) * pitch - card.height / 2
            return (
              <div
                key={r}
                ref={(element) => {
                  flatRows.current[r] = element
                }}
                className="marquee__flat-row"
                // The frame loop moves the row (translateX); here only its place and height.
                style={{ top, height: card.height }}
              >
                {Array.from({ length: copies * n }, (_, j) => (
                  <img
                    key={j}
                    src={images[j % n].src}
                    alt=""
                    draggable={false}
                    className="marquee__flat-card"
                    style={{ left: j * step, width: card.width, height: card.height, borderRadius: card.radius }}
                  />
                ))}
              </div>
            )
          })}
        </div>
      )}

      <div className="marquee__backdrop" aria-hidden="true" />
      <div className="marquee__content">{children}</div>

      <p id={hintId} className="visually-hidden">
        Use as setas para a esquerda e para a direita para empurrar as fileiras de imagens. Com o mouse ou o dedo, arraste uma
        fileira para o lado.
      </p>
      <ul className="visually-hidden" aria-label="Imagens do letreiro">
        {uniqueAlts.map((alt) => (
          <li key={alt}>{alt}</li>
        ))}
      </ul>
    </div>
  )
}
