// "Dentro do campo" (phase 13): goals, and later the grass, the tunnel and the ad boards.
// It only changes the spec through the store actions.

import { useMemo } from 'react'
import { computeCapacity } from '../core/capacity'
import { isCornerAvailable, isSectionBuilt, sectionsLayout } from '../core/sectionPlan'
import { TUNNEL_CORNER } from '../core/tunnelGeometry'
import { DEFAULT_GOALS, type GoalNetStyle, type GrassPattern } from '../core/spec'
import { formatInteger } from './format'
import { useStadiumStore } from '../store/useStadiumStore'
import AdBoardControls from './AdBoardControls'
import ColorField from './ColorField'

const NET_STYLES: { value: GoalNetStyle; label: string; hint: string }[] = [
  { value: 'box', label: 'Retangular', hint: 'Rede em caixa: teto reto atrás do travessão e fundo inclinado até o chão.' },
  { value: 'veil', label: 'Véu de noiva', hint: 'A rede sobe até uma barra alta atrás do gol e cai em curva até o chão.' },
]

const PATTERNS: { value: GrassPattern; label: string }[] = [
  { value: 'plain', label: 'Liso' },
  { value: 'stripes', label: 'Listras' },
  { value: 'checker', label: 'Xadrez' },
  { value: 'circles', label: 'Círculos' },
]

type TunnelKind = 'fixed' | 'retractable'

const TUNNEL_KINDS: { value: TunnelKind | 'none'; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'fixed', label: 'Fixo' },
  { value: 'retractable', label: 'Retrátil (sanfona)' },
]

export default function PitchControls() {
  const goals = useStadiumStore((state) => state.spec.goals ?? DEFAULT_GOALS)
  const setGoalNetStyle = useStadiumStore((state) => state.setGoalNetStyle)
  const setGoalNetColor = useStadiumStore((state) => state.setGoalNetColor)
  const pattern = useStadiumStore((state) => state.spec.pitch?.pattern ?? 'plain')
  const setGrassPattern = useStadiumStore((state) => state.setGrassPattern)
  const spec = useStadiumStore((state) => state.spec)
  const setTunnelKind = useStadiumStore((state) => state.setTunnelKind)
  const setTunnelPosition = useStadiumStore((state) => state.setTunnelPosition)
  const lower = spec.tiers.find((tier) => tier.level === 0)
  const tunnel = lower?.tunnel
  // Where the tunnel comes out must be built (west side, or the south-west corner).
  const layoutOfSections = sectionsLayout(spec.layout)
  const builtAt = (position: 'side' | 'corner') =>
    lower?.sections.some(
      (s) =>
        isSectionBuilt(s, layoutOfSections) &&
        (position === 'side' ? s.placement.kind === 'side' && s.placement.side === 'west' : s.placement.kind === 'corner' && s.placement.corner === TUNNEL_CORNER),
    ) ?? false
  const sideBuilt = tunnel ? builtAt(tunnel.position) : false
  // A corner that the shape leaves open can never have the tunnel.
  const cornerOpen = !isCornerAvailable({ kind: 'corner', corner: TUNNEL_CORNER }, layoutOfSections)
  // Seats the tunnel takes (capacity with and without it).
  const removed = useMemo(() => {
    if (!tunnel || !lower) return 0
    const without = { ...spec, tiers: spec.tiers.map((t) => (t.id === lower.id ? { ...t, tunnel: undefined } : t)) }
    return computeCapacity(without) - computeCapacity(spec)
  }, [spec, tunnel, lower])

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Dentro do campo</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Gramado</span>
          <select value={pattern} onChange={(event) => setGrassPattern(event.target.value as GrassPattern)}>
            {PATTERNS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">O desenho que o cortador de grama deixa no gramado.</p>
      {lower && (
        <>
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Túnel de vestiário</span>
              <select
                value={tunnel?.kind ?? 'none'}
                onChange={(event) => setTunnelKind(event.target.value === 'none' ? null : (event.target.value as TunnelKind))}
              >
                {TUNNEL_KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {tunnel && (
            <>
              <div className="segmented" role="group" aria-label="Posição do túnel">
                {(['side', 'corner'] as const).map((position) => (
                  <button
                    key={position}
                    type="button"
                    className="segmented__button"
                    aria-pressed={tunnel.position === position}
                    disabled={position === 'corner' && cornerOpen && tunnel.position !== 'corner'}
                    onClick={() => setTunnelPosition(position)}
                  >
                    {position === 'side' ? 'Na lateral' : 'Na diagonal'}
                  </button>
                ))}
              </div>
              <p className="slider-control__hint">
                {tunnel.position === 'corner' && cornerOpen
                  ? 'Este formato não tem o canto sudoeste: o túnel na diagonal não aparece. Escolha "Na lateral" ou um formato com cantos.'
                  : !sideBuilt
                  ? `Ligue ${tunnel.position === 'side' ? 'a lateral oeste' : 'o canto sudoeste'} do anel inferior: é de lá que o túnel sai.`
                  : removed > 0
                    ? `Sai de baixo do anel inferior e tira ${formatInteger(removed)} lugares das primeiras fileiras.`
                    : 'Sai de baixo do anel inferior; a mureta é alta, então nenhuma cadeira sai.'}
                {tunnel.position === 'corner' && sideBuilt && ' Fica na diagonal do canto sudoeste, como nos estádios de futebol americano.'}
                {cornerOpen && tunnel.position === 'side' && ' "Na diagonal" precisa do canto sudoeste (este formato o deixa aberto).'}
              </p>
            </>
          )}
        </>
      )}
      <div className="segmented" role="group" aria-label="Rede do gol">
        {NET_STYLES.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented__button"
            aria-pressed={goals.netStyle === option.value}
            onClick={() => setGoalNetStyle(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="slider-control__hint">{NET_STYLES.find((option) => option.value === goals.netStyle)?.hint}</p>
      <ColorField label="Cor da rede" value={goals.netColor} onChange={setGoalNetColor} />
      <AdBoardControls />
    </section>
  )
}
