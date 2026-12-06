// Ad boards around the field (phase 13): none, static or LED, the texts (fictitious sponsors)
// and the two colors. It only reads and changes the StadiumSpec through the store.

import { type BoardKind, LED_INTERVAL, MAX_BOARD_TEXT_LENGTH, MAX_BOARD_TEXTS } from '../core/adBoards'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import NameField from './NameField'

const KINDS: { value: BoardKind | 'none'; label: string }[] = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'static', label: 'Estáticas' },
  { value: 'led', label: 'LED' },
]

export default function AdBoardControls() {
  const boards = useStadiumStore((state) => state.spec.boards)
  const setBoardsKind = useStadiumStore((state) => state.setBoardsKind)
  const setBoardText = useStadiumStore((state) => state.setBoardText)
  const addBoardText = useStadiumStore((state) => state.addBoardText)
  const removeBoardText = useStadiumStore((state) => state.removeBoardText)
  const setBoardColor = useStadiumStore((state) => state.setBoardColor)
  const setTierStrips = useStadiumStore((state) => state.setTierStrips)
  const hasUpperTier = useStadiumStore((state) => state.spec.tiers.some((tier) => tier.level >= 1))

  return (
    <>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Placas de publicidade</span>
          <select
            value={boards?.kind ?? 'none'}
            onChange={(event) => setBoardsKind(event.target.value === 'none' ? null : (event.target.value as BoardKind))}
          >
            {KINDS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {boards && (
        <>
          <p className="slider-control__hint">
            {boards.kind === 'led'
              ? `Painéis de LED em volta do campo: os anúncios trocam a cada ${LED_INTERVAL} segundos.`
              : 'Placas em volta do campo, cada uma com um dos textos, em sequência.'}
          </p>
          {boards.texts.map((text, index) => (
            <div key={`${index}:${text}`} className="board-text">
              <NameField
                label={`Anúncio ${index + 1}`}
                value={text}
                maxLength={MAX_BOARD_TEXT_LENGTH}
                onCommit={(value) => setBoardText(index, value)}
              />
              {boards.texts.length > 1 && (
                <button
                  type="button"
                  className="icon-button board-text__remove"
                  aria-label={`Tirar o anúncio ${index + 1}`}
                  title="Tirar este anúncio"
                  onClick={() => removeBoardText(index)}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {boards.texts.length < MAX_BOARD_TEXTS && (
            <button type="button" className="segmented__button board-text__add" onClick={addBoardText}>
              + Anúncio
            </button>
          )}
          <p className="slider-control__hint">Use nomes inventados: até {MAX_BOARD_TEXTS} anúncios de {MAX_BOARD_TEXT_LENGTH} letras.</p>
          <ColorField label="Fundo das placas" value={boards.background} onChange={(color) => setBoardColor('background', color)} />
          <ColorField label="Texto das placas" value={boards.textColor} onChange={(color) => setBoardColor('textColor', color)} />
          <div className="choice-rows">
            <label className="choice-rows__check">
              <input
                type="checkbox"
                checked={boards.tierStrips === true}
                disabled={!hasUpperTier}
                onChange={(event) => setTierStrips(event.target.checked)}
              />
              Faixa de LED entre os anéis
            </label>
          </div>
          <p className="slider-control__hint">
            {hasUpperTier
              ? 'Na frente de cada anel superior, com os mesmos anúncios, sempre trocando.'
              : 'Precisa de um anel superior: a faixa fica na frente dele.'}
          </p>
        </>
      )}
    </>
  )
}
