// Circulation (phase 14): how people get in and out. Vomitories for now; outside stairs and
// ramps come next. It only reads and changes the StadiumSpec through the store.

import { useMemo } from 'react'
import { computeCapacity } from '../core/capacity'
import { resolveTiers } from '../core/tierLayout'
import { VOMITORY_MIN_ROWS, vomitoryRows } from '../core/vomitoryGeometry'
import { VOMITORY_EVERY } from '../core/rowLayout'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatInteger } from './format'

export default function CirculationControls() {
  const spec = useStadiumStore((state) => state.spec)
  const setVomitories = useStadiumStore((state) => state.setVomitories)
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
    </section>
  )
}
