// Circulation (phase 14): how people get in and out. Vomitories and the outside exits
// (stair towers or helical ramps). It only reads and changes the StadiumSpec through the store.

import { useMemo } from 'react'
import { computeCapacity } from '../core/capacity'
import { exitAnchors } from '../core/exitStairs'
import type { ExitKind } from '../core/spec'
import { resolveTiers } from '../core/tierLayout'
import { VOMITORY_MIN_ROWS, vomitoryRows } from '../core/vomitoryGeometry'
import { VOMITORY_EVERY } from '../core/rowLayout'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatInteger } from './format'

const EXIT_OPTIONS: { value: ExitKind; label: string }[] = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'stairs', label: 'Escadas' },
  { value: 'ramps', label: 'Rampas helicoidais' },
]

export default function CirculationControls() {
  const spec = useStadiumStore((state) => state.spec)
  const setVomitories = useStadiumStore((state) => state.setVomitories)
  const setExits = useStadiumStore((state) => state.setExits)
  const exits: ExitKind = spec.exits ?? 'none'
  // Corners where a tower fits (the stand there is tall enough).
  const towers = useMemo(() => exitAnchors(spec).length, [spec])
  const on = spec.tiers.length > 0 && spec.tiers.every((tier) => tier.vomitories)

  // Seats the vomitories take, and the tiers too short to have them.
  const info = useMemo(() => {
    if (!on) return { removed: 0, short: 0 }
    const without = { ...spec, tiers: spec.tiers.map(({ vomitories: _v, ...tier }) => tier) }
    const short = resolveTiers(spec.tiers).filter((tier) => !vomitoryRows(tier)).length
    return { removed: computeCapacity(without) - computeCapacity(spec), short }
  }, [spec, on])

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Circulação</h2>
      <p className="slider-control__hint">Os corredores entre os blocos de cadeiras já têm escadas.</p>
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={on}
            disabled={spec.tiers.length === 0}
            onChange={(event) => setVomitories(event.target.checked)}
          />
          Vomitórios (aberturas na arquibancada)
        </label>
      </div>
      <p className="slider-control__hint">
        {on
          ? `Entradas no meio de cada anel, a cada ${VOMITORY_EVERY} corredores. Tiram ${formatInteger(info.removed)} lugares.` +
            (info.short > 0 ? ` Anéis com menos de ${VOMITORY_MIN_ROWS} fileiras ficam sem.` : '')
          : 'Túneis por baixo dos degraus, por onde o público entra e sai. Tiram algumas cadeiras.'}
      </p>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Saídas externas</span>
          <select value={exits} onChange={(event) => setExits(event.target.value as ExitKind)}>
            {EXIT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {exits === 'none'
          ? 'Torres de escada ou rampas em espiral por fora do estádio, nas quatro quinas.'
          : towers < 4
            ? `Em ${towers} de 4 quinas (as outras não têm arquibancada alta o bastante).`
            : exits === 'stairs'
              ? 'Uma torre de escada em cada quina, por fora, até o alto da arquibancada.'
              : 'Uma rampa em espiral em cada quina (inclinação acessível, 8,3%), até o alto da arquibancada.'}
      </p>
    </section>
  )
}
