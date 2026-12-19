// Phase 44, step 4: the section with the 3D stadium, in its own chunk (it brings three.js and the
// generator, so the opening does not wait for them). The stadium turns slowly, the camera leans a
// little toward the pointer, and a drag (or the arrow keys) turns it. Off screen or in a hidden tab
// it stops; with reduced motion it stands still. Without WebGL: a picture of it.

import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { createFromTemplate } from '../../core/templates'
import { homeFacts, SHOWCASE_TEMPLATE, showcaseStadium } from '../../core/showcase'
import { useOnScreen, useReducedMotion } from '../motion'
import { createShowcaseScene, type ShowcaseScene } from './showcaseScene'
import { approach, idleDrift, pointerToParallax, SPIN, throwSpin, DRAG_TURN } from './showcaseMath'

/** Below this width the stadium sits above the text instead of beside it (px). */
const NARROW = 900
/** Sharpness: 1.5 device pixels per pixel at most (CLAUDE.md), 1 on narrow screens (less detail). */
const MAX_DPR = 1.5
/** A turn with the arrow keys (radians, a look). */
const KEY_TURN = 0.6

const number = (value: number) => value.toLocaleString('pt-BR')

export default function StadiumShowcase() {
  const reduced = useReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onScreen = useOnScreen(stageRef)
  const facts = useMemo(() => homeFacts(), [])
  const [failed, setFailed] = useState(false)
  const sceneRef = useRef<ShowcaseScene | null>(null)

  // Motion state: refs, nothing re-renders per frame.
  const turn = useRef(0.6)
  const spin = useRef(0)
  const tilt = useRef<[number, number]>([0, 0])
  const pointer = useRef<[number, number] | null>(null)
  const drag = useRef({ active: false, x: 0, lastX: 0, lastT: 0, v: 0 })
  const dirty = useRef(true)

  // The scene: made once (the stadium data, then the GPU objects), freed when the section goes.
  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return
    const style = getComputedStyle(stage)
    const ink = style.getPropertyValue('--home-text').trim() || '#eef0f3'
    const background = style.getPropertyValue('--home-bg').trim() || '#08090b'
    const ratio = window.innerWidth < NARROW ? 1 : Math.min(window.devicePixelRatio || 1, MAX_DPR)
    const scene = createShowcaseScene(canvas, showcaseStadium(createFromTemplate(SHOWCASE_TEMPLATE)), { ink, background }, ratio)
    if (!scene) {
      setFailed(true)
      return
    }
    sceneRef.current = scene
    dirty.current = true
    const onLost = (event: Event) => {
      event.preventDefault()
      setFailed(true)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      sceneRef.current = null
      scene.dispose()
    }
  }, [])

  // The frame loop: only on screen with a visible tab.
  useEffect(() => {
    if (failed || !onScreen) return
    let frame = 0
    let last = 0
    const draw = () => {
      const stage = stageRef.current
      const scene = sceneRef.current
      if (!stage || !scene) return
      const box = stage.getBoundingClientRect()
      scene.render({ width: box.width, height: box.height, turn: turn.current, tilt: tilt.current, shift: box.width >= NARROW ? 0.2 : 0 })
    }
    const loop = (time: number) => {
      const seconds = last ? Math.min(0.05, (time - last) / 1000) : 0
      last = time
      if (!reduced) {
        if (!drag.current.active) {
          // After a throw, the speed eases back to the slow turn.
          spin.current = approach(spin.current, SPIN, seconds, 1.2)
          turn.current += spin.current * seconds
        }
        const aim = pointer.current ?? idleDrift(time / 1000)
        tilt.current = [approach(tilt.current[0], aim[0], seconds, 3), approach(tilt.current[1], aim[1], seconds, 3)]
        dirty.current = true
      }
      if (dirty.current) {
        draw()
        dirty.current = false
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    // A size change redraws (also when still).
    const observer = new ResizeObserver(() => {
      dirty.current = true
    })
    if (stageRef.current) observer.observe(stageRef.current)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [failed, onScreen, reduced])

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && !reduced) pointer.current = pointerToParallax(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect())
    const d = drag.current
    if (!d.active) return
    const now = performance.now()
    d.v = d.v * 0.4 + ((event.clientX - d.lastX) / Math.max(1, now - d.lastT)) * 0.6
    turn.current += (event.clientX - d.lastX) * DRAG_TURN
    d.lastX = event.clientX
    d.lastT = now
    dirty.current = true
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    drag.current = { active: true, x: event.clientX, lastX: event.clientX, lastT: performance.now(), v: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerUp = () => {
    const d = drag.current
    if (!d.active) return
    d.active = false
    spin.current = reduced || performance.now() - d.lastT > 80 ? 0 : throwSpin(d.v)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    turn.current += event.key === 'ArrowRight' ? KEY_TURN : -KEY_TURN
    dirty.current = true
  }

  return (
    <section className="showcase" aria-labelledby="showcase-title">
      <div
        ref={stageRef}
        className="showcase__stage"
        role="img"
        aria-label={`${facts.shown.name}, um dos modelos prontos, desenhado em 3D. Arraste ou use as setas para girar.`}
        tabIndex={failed ? -1 : 0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          pointer.current = null
        }}
      >
        {failed ? (
          <img className="showcase__still" src="/home/estadio-3d.webp" alt="" />
        ) : (
          <canvas ref={canvasRef} className="showcase__canvas" aria-hidden="true" />
        )}
      </div>

      <div className="showcase__text">
        <p className="home__eyebrow">O mesmo gerador do construtor</p>
        <h2 id="showcase-title" className="showcase__title">
          Cada cadeira, contada uma a uma
        </h2>
        <p className="showcase__lead">
          Este é o modelo pronto “{facts.shown.name}”, desenhado pelo mesmo código que monta o seu estádio. A capacidade não é um
          chute: é a soma das cadeiras que cabem em cada fileira.
        </p>
        <dl className="showcase__facts">
          <div>
            <dt>lugares neste estádio</dt>
            <dd>{number(facts.shown.capacity)}</dd>
          </div>
          <div>
            <dt>modelos prontos</dt>
            <dd>{number(facts.templates)}</dd>
          </div>
          <div>
            <dt>fachadas para escolher</dt>
            <dd>{number(facts.facades)}</dd>
          </div>
          <div>
            <dt>coberturas para escolher</dt>
            <dd>{number(facts.roofs)}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
