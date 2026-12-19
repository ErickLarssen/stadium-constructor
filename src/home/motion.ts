// Phase 44: two small hooks for the home animations: reduced motion and "is it on screen".

import { type RefObject, useEffect, useState } from 'react'

/** The person asked the system for less motion (updates live). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true)
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

/** True while at least a sliver of the element is on screen and the tab is visible. */
export function useOnScreen(ref: RefObject<HTMLElement | null>, margin = '0px'): boolean {
  // Without IntersectionObserver (very old browsers): always "on screen".
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined')
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.01, rootMargin: margin })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, margin])
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return inView && visible
}
