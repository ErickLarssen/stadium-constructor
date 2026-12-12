// The facade gallery (phase 29): every facade of the catalogue with a small picture and two filters.
// It stays open over the scene, so each click shows the facade on the stadium right behind it.

import { useEffect, useMemo, useRef, useState } from 'react'
import { facadePalette } from '../core/catalog/buildFacade'
import { FACADES } from '../core/catalog/facades'
import { STYLE_ENTRIES, type StyleEntry } from '../core/catalog/stylePreviews'
import type { DesignLevel, DesignTheme, FacadeDesign } from '../core/catalog/types'
import { useFacadeGalleryStore } from '../store/useFacadeGalleryStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { facadePicture, PICTURE_HEIGHT, PICTURE_WIDTH } from './facadePicture'

const LEVELS: { value: DesignLevel | 'all'; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'simple', label: 'Simples' },
  { value: 'medium', label: 'Médias' },
  { value: 'advanced', label: 'Sofisticadas' },
]

const THEMES: { value: DesignTheme | 'all'; label: string }[] = [
  { value: 'all', label: 'Todos os temas' },
  { value: 'masonry', label: 'Alvenaria e concreto' },
  { value: 'metal', label: 'Metal' },
  { value: 'fabric', label: 'Tecido' },
  { value: 'glass', label: 'Vidro' },
  { value: 'nature', label: 'Natureza' },
  { value: 'graphic', label: 'Cores e desenhos' },
  { value: 'light', label: 'Luz' },
]

const ORDER: Record<DesignLevel, number> = { simple: 0, medium: 1, advanced: 2 }
type Entry = FacadeDesign | StyleEntry
/** Simple ones first. */
const ENTRIES: readonly Entry[] = [...STYLE_ENTRIES, ...FACADES].sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.id.localeCompare(b.id))

/** Pictures already drawn, by design and club colors. */
const pictures = new Map<string, string>()

/** The picture of one facade. Drawn only when it comes into view, so opening the gallery is quick. */
function Picture({ entry }: { entry: Entry }) {
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const key = `${entry.id}${colors.primary}${colors.secondary}`
  const [drawn, setDrawn] = useState<{ key: string; url: string } | null>(null)
  const box = useRef<HTMLSpanElement>(null)
  const url = pictures.get(key) ?? (drawn?.key === key ? drawn.url : undefined)
  useEffect(() => {
    if (url || !box.current) return
    const observer = new IntersectionObserver((seen) => {
      if (!seen.some((one) => one.isIntersecting)) return
      observer.disconnect()
      const picture = facadePicture(entry, facadePalette(entry, undefined, colors))
      pictures.set(key, picture)
      setDrawn({ key, url: picture })
    })
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [url, key, entry, colors])
  return (
    <span ref={box} className="gallery__picture" style={{ aspectRatio: `${PICTURE_WIDTH} / ${PICTURE_HEIGHT}` }}>
      {url && <img src={url} alt="" />}
    </span>
  )
}

export default function FacadeGallery() {
  const open = useFacadeGalleryStore((state) => state.open)
  const close = useFacadeGalleryStore((state) => state.close)
  const facade = useStadiumStore((state) => state.spec.facade)
  const ledOn = useStadiumStore((state) => state.spec.lighting?.facade !== undefined)
  const setFacadeStyle = useStadiumStore((state) => state.setFacadeStyle)
  const setFacadeDesign = useStadiumStore((state) => state.setFacadeDesign)
  const [level, setLevel] = useState<DesignLevel | 'all'>('all')
  const [theme, setTheme] = useState<DesignTheme | 'all'>('all')
  const closeButton = useRef<HTMLButtonElement>(null)
  const entries = useMemo(() => ENTRIES.filter((entry) => (level === 'all' || entry.level === level) && (theme === 'all' || entry.theme === theme)), [level, theme])

  useEffect(() => {
    if (!open) return
    closeButton.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  if (!open) return null
  const chosen = (entry: Entry) => ('style' in entry ? (facade?.style ?? 'none') === entry.style : facade?.design === entry.id)
  return (
    <section className="gallery" role="dialog" aria-labelledby="gallery-title">
      <header className="gallery__header">
        <h2 id="gallery-title">Fachadas ({entries.length})</h2>
        <button ref={closeButton} type="button" className="button" onClick={close}>
          Fechar
        </button>
      </header>
      <div className="gallery__filters">
        <select aria-label="Nível" value={level} onChange={(event) => setLevel(event.target.value as DesignLevel | 'all')}>
          {LEVELS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select aria-label="Tema" value={theme} onChange={(event) => setTheme(event.target.value as DesignTheme | 'all')}>
          {THEMES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {ledOn && <p className="slider-control__hint">O LED na fachada está ligado (seção Iluminação) e cobre estas opções.</p>}
      {entries.length === 0 && <p className="slider-control__hint">Nenhuma fachada com esses dois filtros.</p>}
      <ul className="gallery__list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              className="gallery__choice"
              aria-pressed={chosen(entry)}
              title={entry.hint}
              onClick={() => ('style' in entry ? setFacadeStyle(entry.style) : setFacadeDesign(entry.id))}
            >
              <Picture entry={entry} />
              <span>{entry.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
