// "Viabilidade" (phase 23, step 2): a traffic light with the feasibility messages of the stadium.
// The rules are in core/feasibility.ts; this only shows them. Clicking a message highlights its
// tier or section in the scene (useFeasibilityStore, screen state only).

import { useEffect, useMemo, useState } from 'react'
import {
  checkFeasibility,
  type FeasibilityLevel,
  type FeasibilityLight,
  type FeasibilityResult,
  feasibilityKey,
  feasibilityLight,
  FIGURES,
  stadiumFigures,
} from '../core/feasibility'
import { useFeasibilityStore } from '../store/useFeasibilityStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { type SeatMap, useViewStore } from '../store/useViewStore'
import { formatInteger } from './format'
import { sectionName, tierName } from './labels'

const LIGHT_LABEL: Record<FeasibilityLight, string> = {
  green: 'Tudo plausível',
  yellow: 'Fora da norma em algum ponto',
  red: 'Algo impossível de construir',
}

/** Choices of the seat map (phase 24). */
const SEAT_MAP_OPTIONS: { value: SeatMap; label: string }[] = [
  { value: 'off', label: 'Desligado' },
  { value: 'view', label: 'Visão' },
  { value: 'rain', label: 'Chuva' },
]

const LEVEL_ICON: Record<FeasibilityLevel, string> = { block: '⛔', warning: '⚠️', info: 'ℹ️' }
const LEVEL_NAME: Record<FeasibilityLevel, string> = { block: 'Bloqueio', warning: 'Aviso', info: 'Informação' }

/** "1 aviso · 2 informações" (only the levels that appear). */
function summary(results: readonly FeasibilityResult[]): string {
  const count = (level: FeasibilityLevel) => results.filter((r) => r.level === level).length
  const parts: string[] = []
  const blocks = count('block')
  const warnings = count('warning')
  const infos = count('info')
  if (blocks) parts.push(`${blocks} ${blocks === 1 ? 'bloqueio' : 'bloqueios'}`)
  if (warnings) parts.push(`${warnings} ${warnings === 1 ? 'aviso' : 'avisos'}`)
  if (infos) parts.push(`${infos} ${infos === 1 ? 'informação' : 'informações'}`)
  return parts.length ? parts.join(' · ') : 'nenhum aviso'
}

export default function FeasibilityPanel() {
  const spec = useStadiumStore((state) => state.spec)
  const results = useMemo(() => checkFeasibility(spec), [spec])
  const figures = useMemo(() => stadiumFigures(spec), [spec])
  const exitTier = spec.tiers.find((t) => t.id === figures.exitTierId)
  const light = feasibilityLight(results)
  const highlight = useFeasibilityStore((state) => state.highlight)
  const toggle = useFeasibilityStore((state) => state.toggle)
  const clear = useFeasibilityStore((state) => state.clear)
  const followNorms = useFeasibilityStore((state) => state.followNorms)
  const setFollowNorms = useFeasibilityStore((state) => state.setFollowNorms)
  const seatMap = useViewStore((state) => state.seatMap)
  const setSeatMap = useViewStore((state) => state.setSeatMap)
  const [open, setOpen] = useState(false)

  // The highlighted message went away (the stadium was fixed): turn the highlight off.
  useEffect(() => {
    if (highlight && !results.some((r) => feasibilityKey(r) === highlight.key)) clear()
  }, [results, highlight, clear])

  // Esc turns the highlight off.
  useEffect(() => {
    if (!highlight) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') clear()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [highlight, clear])

  /** "Anel superior · Canto nordeste", "Anel inferior" or "Campo". */
  function where(result: FeasibilityResult): string {
    if (!result.target) return 'Campo'
    const tier = spec.tiers.find((t) => t.id === result.target?.tierId)
    const name = tier ? tierName(tier.level, spec.tiers.length) : 'Anel'
    return result.target.placement ? `${name} · ${sectionName(result.target.placement)}` : name
  }

  return (
    <div className="feasibility">
      <button
        type="button"
        className="feasibility__summary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={open ? 'Esconder a lista' : 'Ver a lista'}
      >
        <span className={`feasibility__light feasibility__light--${light}`} aria-hidden="true" />
        <span className="feasibility__text">
          <span className="feasibility__label">Viabilidade: {LIGHT_LABEL[light]}</span>
          <span className="feasibility__count">{summary(results)}</span>
        </span>
        <span className="feasibility__chevron" aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      <label
        className="feasibility__norms"
        title="Ligada, o editor não deixa criar nem piorar um problema de norma oficial. Estádios abertos de um link ficam como estão."
      >
        <input type="checkbox" checked={followNorms} onChange={(event) => setFollowNorms(event.target.checked)} />
        Seguir normas FIFA/UEFA
      </label>
      <div className="feasibility__map">
        <span className="feasibility__map-label">Mapa nas cadeiras</span>
        <div className="segmented" role="group" aria-label="Mapa nas cadeiras">
          {SEAT_MAP_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className="segmented__button"
              aria-pressed={seatMap === option.value}
              onClick={() => setSeatMap(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <dl className="feasibility__figures" aria-label="Números do estádio">
          <div>
            <dt>Tempo de saída</dt>
            <dd>
              {figures.exitMinutes === null
                ? '—'
                : `${figures.exitMinutes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} min`}
              <small>
                {exitTier ? `${tierName(exitTier.level, spec.tiers.length)}, o mais lento. ` : ''}
                Referência: até {FIGURES.exitReferenceMinutes} min (SGSA). Estimativa pelos corredores.
              </small>
            </dd>
          </div>
          <div>
            <dt>Catracas necessárias</dt>
            <dd>
              {formatInteger(figures.turnstiles)}
              <small>
                Para todos entrarem em {FIGURES.entryMinutes} min, {formatInteger(FIGURES.turnstilePerHour)} pessoas por
                catraca por hora (FIFA 5.1, SGSA).
              </small>
            </dd>
          </div>
          <div>
            <dt>Categoria UEFA estimada</dt>
            <dd>
              {figures.uefaCategory === 0 ? 'Nenhuma' : figures.uefaCategory}
              <small>
                {figures.categoryLimitedByField ? 'Limitada pelo tamanho do campo. ' : ''}
                Só pela capacidade e pelo campo; iluminação, área de TV e vagas VIP ainda não entram.
              </small>
            </dd>
          </div>
        </dl>
      )}
      {open && (
        <ul className="feasibility__list">
          {results.length === 0 && <li className="feasibility__empty">Nada fora das referências usadas.</li>}
          {results.map((result) => {
            const key = feasibilityKey(result)
            const target = result.target
            const selected = highlight?.key === key
            return (
              <li key={key}>
                <button
                  type="button"
                  className={`feasibility__item${selected ? ' feasibility__item--selected' : ''}`}
                  disabled={!target}
                  aria-pressed={target ? selected : undefined}
                  title={target ? (selected ? 'Tirar o destaque (Esc)' : 'Destacar na cena') : undefined}
                  onClick={() => target && toggle({ key, target })}
                >
                  <span className="feasibility__icon" aria-label={LEVEL_NAME[result.level]}>
                    {LEVEL_ICON[result.level]}
                  </span>
                  <span className="feasibility__body">
                    <span className="feasibility__where">{where(result)}</span>
                    <span className="feasibility__message">{result.message}</span>
                    <span className="feasibility__source">
                      Fonte: {result.source}
                      {result.norm ? '' : ' (referência não oficial)'}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
