// Phase 44, step 4: the place of the 3D stadium on the home. Its code (three.js and the generator)
// is downloaded only when the section gets near the screen (docs/HOME.md, decision 3).

import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const StadiumShowcase = lazy(() => import('./showcase/StadiumShowcase'))

/**
 * Start downloading as soon as the section peeks in (the opening fills the first screen, so this is
 * the first scroll). The 2 px keep a section that only touches the bottom edge from counting.
 */
const AHEAD = '0px 0px -2px 0px'

export default function ShowcaseSection() {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const element = ref.current
    if (!element || near) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: AHEAD })
    observer.observe(element)
    return () => observer.disconnect()
  }, [near])
  const placeholder = <div className="showcase showcase--waiting" aria-hidden="true" />
  // "Como funciona" in the footer jumps here.
  return <div ref={ref} id="como-funciona">{near ? <Suspense fallback={placeholder}>{<StadiumShowcase />}</Suspense> : placeholder}</div>
}
