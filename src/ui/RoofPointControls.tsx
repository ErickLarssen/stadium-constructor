// "Forma da cobertura" (phase 30, steps 1 and 2): the 12 points around the roof, one slider per point that can
// move on its own with the chosen symmetry, or dragged on the roof itself. A point stops at the limit of a
// real roof and the reason shows under it. Only changes the spec through the store.

import { useState } from 'react'
import type { FreeMirror } from '../core/freePlan'
import { type RoofLimit, roofSystem } from '../core/roofLimits'
import { defaultRoofPoints, independentRoofPoints, isPlainRoof, ROOF_POINT_RANGES, type RoofPointKind } from '../core/roofShape'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { formatMeters } from './format'
import { ROOF_HANDLE_COLORS, roofLimitText } from './roofLimitText'
import SliderControl from './SliderControl'

const KINDS: { value: RoofPointKind; label: string; hint: string }[] = [
  { value: 'inner', label: 'Borda', hint: 'Quanto a cobertura avança sobre o campo em cada ponto. Negativo: ela recua.' },
  { value: 'outer', label: 'Beiral', hint: 'Quanto a cobertura passa da parede, para fora do estádio.' },
  { value: 'height', label: 'Altura', hint: 'Quanto a cobertura sobe em cada ponto. A parede de trás sobe junto.' },
]

const MIRRORS: { value: FreeMirror | 'free'; label: string }[] = [
  { value: 'both', label: 'Nos dois' },
  { value: 'sides', label: 'Laterais iguais' },
  { value: 'ends', label: 'Fundos iguais' },
  { value: 'free', label: 'Livre' },
]

/** The places of the points, going round from the middle of the north end to the east. */
const ENDS = ['norte', 'sul']
const SIDES = ['leste', 'oeste']

/** Name of a point. With a symmetry, the names of what it moves together with it are left out. */
function pointName(index: number, mirror: FreeMirror | undefined): string {
  const sameEnds = mirror === 'ends' || mirror === 'both'
  const sameSides = mirror === 'sides' || mirror === 'both'
  if (index % 6 === 0) return sameEnds ? 'Meio dos fundos' : `Meio do fundo ${ENDS[index / 6]}`
  if (index % 6 === 3) return sameSides ? 'Meio das laterais' : `Meio da lateral ${SIDES[(index - 3) / 6]}`
  const end = index < 3 || index > 9 ? 'norte' : 'sul'
  const side = index < 6 ? 'leste' : 'oeste'
  // Points 1, 5, 7 and 11 are near an end; 2, 4, 8 and 10 near a touchline side.
  const near = index % 6 === 1 || index % 6 === 5 ? 'perto do fundo' : 'perto da lateral'
  const where = sameEnds && sameSides ? 'Cantos' : sameEnds ? `Cantos do lado ${side}` : sameSides ? `Cantos do fundo ${end}` : `Canto ${end}-${side}`
  return `${where}, ${near}`
}

export default function RoofPointControls() {
  const points = useStadiumStore((state) => state.spec.roof.points) ?? defaultRoofPoints()
  const setRoofPoint = useStadiumStore((state) => state.setRoofPoint)
  const setRoofMirror = useStadiumStore((state) => state.setRoofMirror)
  const resetRoofPoints = useStadiumStore((state) => state.resetRoofPoints)
  const system = useStadiumStore((state) => roofSystem(state.spec.roof))
  const editing = useViewStore((state) => state.editingRoof)
  const setEditing = useViewStore((state) => state.setEditingRoof)
  const [kind, setKind] = useState<RoofPointKind>('inner')
  // The slider that stopped at a limit, and which one.
  const [stopped, setStopped] = useState<{ slider: string; reason: RoofLimit } | null>(null)

  return (
    <details className="tier-card__more">
      <summary>Forma da cobertura</summary>
      <div className="choice-rows">
        <button type="button" className={`button${editing ? ' button--primary' : ''}`} onClick={() => setEditing(!editing)}>
          {editing ? 'Concluir' : 'Arrastar na cena'}
        </button>
      </div>
      <p className="slider-control__hint">
        {editing
          ? 'Arraste os pontos sobre a cobertura. Fora deles, o mouse gira a câmera. Esc ou "Concluir" termina.'
          : 'Puxe a cobertura com o mouse, ou use os controles abaixo.'}
      </p>
      <div className="segmented" role="group" aria-label="O que mudar na cobertura">
        {KINDS.map((option) => (
          <button key={option.value} type="button" className="segmented__button" aria-pressed={kind === option.value} onClick={() => setKind(option.value)}>
            {editing && <span className="handle-dot" style={{ background: ROOF_HANDLE_COLORS[option.value] }} />}
            {option.label}
          </button>
        ))}
      </div>
      <p className="slider-control__hint">{KINDS.find((option) => option.value === kind)?.hint}</p>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Simetria</span>
          <select value={points.mirror ?? 'free'} onChange={(event) => setRoofMirror(event.target.value === 'free' ? null : (event.target.value as FreeMirror))}>
            {MIRRORS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {independentRoofPoints(points.mirror).map((index) => (
        <SliderControl
          key={`${kind}${index}`}
          label={pointName(index, points.mirror)}
          value={points[kind][index]}
          range={ROOF_POINT_RANGES[kind]}
          format={(value) => (value > 0 ? `+${formatMeters(value)}` : formatMeters(value))}
          onChange={(value) => {
            const reason = setRoofPoint(kind, index, value)
            setStopped(reason && { slider: `${kind}${index}`, reason })
          }}
          hint={stopped?.slider === `${kind}${index}` ? roofLimitText(stopped.reason, system) : undefined}
        />
      ))}
      <div className="choice-rows">
        <button type="button" className="button" disabled={isPlainRoof(points)} onClick={resetRoofPoints}>
          Voltar à forma normal
        </button>
      </div>
    </details>
  )
}
