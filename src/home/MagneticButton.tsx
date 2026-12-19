// Phase 44, step 3: a link styled as a button that is pulled toward the pointer when it comes near,
// and glides back when it leaves (home.css: .magnetic). Off on touch screens and with reduced motion;
// the keyboard uses it as a normal link (visible focus).

import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react'
import { MAGNET, magnetOffset } from './magnet'
import { useReducedMotion } from './motion'

export default function MagneticButton({ href, onClick, children, variant = 'main' }: { href: string; onClick: (event: MouseEvent<HTMLAnchorElement>) => void; children: ReactNode; variant?: 'main' | 'ghost' }) {
  const reduced = useReducedMotion()
  const linkRef = useRef<HTMLAnchorElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const link = linkRef.current
    const label = labelRef.current
    // Only with a mouse or pen that can hover, and without reduced motion.
    if (!link || !label || reduced || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return
    let frame = 0
    const move = (x: number, y: number) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        link.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
        // The label follows a bit more: the button feels soft.
        label.style.transform = `translate(${(x * 0.4).toFixed(1)}px, ${(y * 0.4).toFixed(1)}px)`
      })
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      // The resting place of the button (without the current pull).
      const rect = link.getBoundingClientRect()
      const matrix = new DOMMatrixReadOnly(getComputedStyle(link).transform)
      const box = { left: rect.left - matrix.m41, top: rect.top - matrix.m42, width: rect.width, height: rect.height }
      const { x, y } = magnetOffset({ x: event.clientX, y: event.clientY }, box, MAGNET)
      move(x, y)
    }
    const onLeave = () => move(0, 0)
    window.addEventListener('pointermove', onMove)
    document.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      link.style.transform = ''
      label.style.transform = ''
    }
  }, [reduced])

  return (
    <a ref={linkRef} href={href} onClick={onClick} className={`magnetic magnetic--${variant}`}>
      <span ref={labelRef} className="magnetic__label">
        {children}
      </span>
    </a>
  )
}
