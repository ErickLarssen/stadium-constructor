// The gallery of the catalogue (phases 29 and 30): every facade, or every roof, with a small picture,
// two filters and the one of the other kind that goes well with the chosen one. It stays open over the
// scene, so each click shows on the stadium right behind it.

import { useEffect, useMemo, useRef, useState } from 'react'
import { facadePalette } from '../core/catalog/buildFacade'
import { FACADES } from '../core/catalog/facades'
import { hasAnyRoof, ROOF_ENTRIES, type RoofEntry, roofEntryId } from '../core/catalog/roofEntries'
import { STYLE_ENTRIES, type StyleEntry } from '../core/catalog/stylePreviews'
import type { DesignLevel, DesignTheme, FacadeDesign } from '../core/catalog/types'
import type { StadiumSpec } from '../core/spec'
import { type GalleryKind, useGalleryStore } from '../store/useGalleryStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { facadePicture, PICTURE_HEIGHT, PICTURE_WIDTH } from './facadePicture'
import { roofPicture } from './roofPicture'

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

type FacadeEntry = FacadeDesign | StyleEntry
type Entry = FacadeEntry | RoofEntry
type ClubColors = StadiumSpec['meta']['colors']

const ORDER: Record<DesignLevel, number> = { simple: 0, medium: 1, advanced: 2 }
/** Simple ones first. */
const inOrder = (entries: readonly Entry[]): readonly Entry[] => [...entries].sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.id.localeCompare(b.id))
const ENTRIES: Record<GalleryKind, readonly Entry[]> = { facade: inOrder([...STYLE_ENTRIES, ...FACADES]), roof: inOrder(ROOF_ENTRIES) }
const NAMES: Record<GalleryKind, { title: string; one: string }> = {
  facade: { title: 'Fachadas', one: 'fachada' },
  roof: { title: 'Coberturas', one: 'cobertura' },
}

const isFacade = (entry: Entry): entry is FacadeEntry => 'skin' in entry
const draw = (entry: Entry, colors: ClubColors) => (isFacade(entry) ? facadePicture(entry, facadePalette(entry, undefined, colors)) : roofPicture(entry.id, colors))

/** Pictures already drawn, by design and club colors. */
const pictures = new Map<string, string>()

/** The picture of one entry. Drawn only when it comes into view, so opening the gallery is quick. */
function Picture({ entry }: { entry: Entry }) {
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const key = `${entry.id}${colors.primary}${colors.secondary}${colors.seat}`
  const [drawn, setDrawn] = useState<{ key: string; url: string } | null>(null)
  const box = useRef<HTMLSpanElement>(null)
  const url = pictures.get(key) ?? (drawn?.key === key ? drawn.url : undefined)
  useEffect(() => {
    if (url || !box.current) return
    let timer = 0
    const observer = new IntersectionObserver((seen) => {
      if (!seen.some((one) => one.isIntersecting)) return
      observer.disconnect()
      // One picture at a time: the page answers between two of them.
      timer = window.setTimeout(() => {
        const picture = draw(entry, colors)
        pictures.set(key, picture)
        setDrawn({ key, url: picture })
      })
    })
    observer.observe(box.current)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [url, key, entry, colors])
  return (
    <span ref={box} className="gallery__picture" style={{ aspectRatio: `${PICTURE_WIDTH} / ${PICTURE_HEIGHT}` }}>
      {url && <img src={url} alt="" />}
    </span>
  )
}

/** The facade or the roof of the stadium now, as an entry of its gallery (a stadium without a roof has none). */
function currentId(spec: StadiumSpec, kind: GalleryKind): string | undefined {
  if (kind === 'roof') return hasAnyRoof(spec.roof) ? roofEntryId(spec.roof) : undefined
  return spec.facade?.design ?? STYLE_ENTRIES.find((entry) => entry.style === (spec.facade?.style ?? 'none'))?.id
}

export default function CatalogGallery() {
  const kind = useGalleryStore((state) => state.open)
  // key: each gallery opens with its own filters and at the top.
  return kind && <Gallery key={kind} kind={kind} />
}

function Gallery({ kind }: { kind: GalleryKind }) {
  const close = useGalleryStore((state) => state.close)
  const other: GalleryKind = kind === 'facade' ? 'roof' : 'facade'
  const chosen = useStadiumStore((state) => currentId(state.spec, kind))
  const otherChosen = useStadiumStore((state) => currentId(state.spec, other))
  const ledOn = useStadiumStore((state) => state.spec.lighting?.facade !== undefined)
  const setFacadeStyle = useStadiumStore((state) => state.setFacadeStyle)
  const setFacadeDesign = useStadiumStore((state) => state.setFacadeDesign)
  const pickRoof = useStadiumStore((state) => state.pickRoof)
  const [level, setLevel] = useState<DesignLevel | 'all'>('all')
  const [theme, setTheme] = useState<DesignTheme | 'all'>('all')
  const closeButton = useRef<HTMLButtonElement>(null)
  const entries = useMemo(() => ENTRIES[kind].filter((entry) => (level === 'all' || entry.level === level) && (theme === 'all' || entry.theme === theme)), [kind, level, theme])

  useEffect(() => {
    closeButton.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [close])

  const pick = (entry: Entry) => {
    if (!isFacade(entry)) pickRoof(entry.id)
    else if ('style' in entry) setFacadeStyle(entry.style)
    else setFacadeDesign(entry.id)
  }
  const current = ENTRIES[kind].find((entry) => entry.id === chosen)
  const match = current && ENTRIES[other].find((entry) => entry.id === current.pair)
  return (
    <section className="gallery" role="dialog" aria-labelledby="gallery-title">
      <header className="gallery__header">
        <h2 id="gallery-title">
          {NAMES[kind].title} ({entries.length})
        </h2>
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
      {kind === 'facade' && ledOn && <p className="slider-control__hint">O LED na fachada está ligado (seção Iluminação) e cobre estas opções.</p>}
      {entries.length === 0 && <p className="slider-control__hint">Nenhuma {NAMES[kind].one} com esses dois filtros.</p>}
      <ul className="gallery__list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" className="gallery__choice" aria-pressed={entry.id === chosen} title={entry.hint} onClick={() => pick(entry)}>
              <Picture entry={entry} />
              <span>{entry.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {match && (
        <footer className="gallery__match">
          <Picture key={match.id} entry={match} />
          <div>
            <p>
              <strong>{current.name}</strong> combina com a {NAMES[other].one} <strong>{match.name}</strong>.
            </p>
            <button type="button" className="button" disabled={match.id === otherChosen} onClick={() => pick(match)}>
              {match.id === otherChosen ? 'Já está no estádio' : `Usar esta ${NAMES[other].one}`}
            </button>
          </div>
        </footer>
      )}
    </section>
  )
}
