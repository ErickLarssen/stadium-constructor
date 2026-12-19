// The editor panel on the right: stadium name, capacity, undo/redo, the club
// identity, one card per tier, the "add tier" button and the roof. Keyboard: Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo.

import { useEffect, useMemo, useState } from 'react'
import { tierBoxCounts } from '../core/boxGeometry'
import { tierBoxWallCounts } from '../core/boxWall'
import { standBenchCut } from '../core/benches'
import { tierCapacity } from '../core/capacity'
import { resolvePlanLayout } from '../core/sectionPlan'
import { MAX_TIERS } from '../core/tierLimits'
import { resolveTiers } from '../core/tierLayout'
import { useStadiumStore } from '../store/useStadiumStore'
import { useWelcomeStore } from '../store/useWelcomeStore'
import BenchControls from './BenchControls'
import CapacityBadge from './CapacityBadge'
import ClubIdentity from './ClubIdentity'
import CrestControls from './CrestControls'
import './editor.css'
import { UNNAMED_STADIUM } from './labels'
import BroadcastControls from './BroadcastControls'
import StandFinishControls from './StandFinishControls'
import SeatTextControls from './SeatTextControls'
import CirculationControls from './CirculationControls'
import FacadeControls from './FacadeControls'
import FeasibilityPanel from './FeasibilityPanel'
import LightingControls from './LightingControls'
import QualityControls from './QualityControls'
import ScreenControls from './ScreenControls'
import PitchControls from './PitchControls'
import RoofControls from './RoofControls'
import ShapeControls from './ShapeControls'
import ShareControls from './ShareControls'
import SiteControls from './SiteControls'
import SurroundingsControls from './SurroundingsControls'
import TierControls from './TierControls'
import { goTo } from '../navigation/navigate'

/** Undo/redo with the keyboard, except while typing in a text box. */
function useUndoRedoShortcuts(undo: () => void, redo: () => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return
      const target = event.target as HTMLElement | null
      const typing = target?.tagName === 'TEXTAREA' || (target?.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range')
      if (typing) return
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])
}

export default function EditorPanel() {
  const spec = useStadiumStore((state) => state.spec)
  const canUndo = useStadiumStore((state) => state.history.past.length > 0)
  const canRedo = useStadiumStore((state) => state.history.future.length > 0)
  const undo = useStadiumStore((state) => state.undo)
  const redo = useStadiumStore((state) => state.redo)
  const addTier = useStadiumStore((state) => state.addTier)
  const showWelcome = useWelcomeStore((state) => state.show)
  useUndoRedoShortcuts(undo, redo)

  // The stadium name also goes on the browser tab.
  const stadiumName = spec.meta.stadiumName || UNNAMED_STADIUM
  useEffect(() => {
    document.title = `${stadiumName} — Construtor de Estádios`
  }, [stadiumName])

  // Tiers from bottom to top, and the seats of each one (from the resolved positions).
  const tiers = useMemo(() => [...spec.tiers].sort((a, b) => a.level - b.level), [spec.tiers])
  const capacities = useMemo(() => {
    const byId = new Map<string, number>()
    const layout = resolvePlanLayout(spec)
    const bench = standBenchCut(spec.benches)
    for (const tier of resolveTiers(spec.tiers)) byId.set(tier.id, tierCapacity(tier, spec.field, layout, bench))
    return byId
  }, [spec])
  // Boxes between tiers plus the boxes of a "paredão de camarotes" (phase 26).
  const boxCounts = useMemo(() => {
    const layout = resolvePlanLayout(spec)
    const counts = tierBoxCounts(spec, layout)
    for (const [id, count] of Object.entries(tierBoxWallCounts(spec, resolveTiers(spec.tiers), layout))) counts[id] = (counts[id] ?? 0) + count
    return counts
  }, [spec])

  // Which tier card is open (only screen state, not part of the stadium).
  const [expandedId, setExpandedId] = useState<string | null>(tiers[0]?.id ?? null)
  const topId = tiers[tiers.length - 1]?.id

  function handleAddTier() {
    addTier()
    // Open the new tier: it is the new top one.
    const added = useStadiumStore.getState().spec.tiers.find((t) => !tiers.some((old) => old.id === t.id))
    if (added) setExpandedId(added.id)
  }

  return (
    <aside className="editor-panel" aria-label="Editor do estádio">
      <header className="editor-panel__header">
        {/* Phase 44: back to the home page (the stadium stays saved). */}
        <a
          className="editor-panel__home"
          href="/"
          onClick={(event) => {
            event.preventDefault()
            goTo('home')
          }}
        >
          ← Início
        </a>
        <div className="editor-panel__top">
          <div className="editor-panel__names">
            <p className="editor-panel__stadium-name">{stadiumName}</p>
            {spec.meta.clubName && <p className="editor-panel__club-name">{spec.meta.clubName}</p>}
          </div>
          <button
            type="button"
            className="icon-button editor-panel__help"
            title="Ajuda"
            aria-label="Ajuda: como usar"
            onClick={() => showWelcome('new')}
          >
            ?
          </button>
        </div>
        <ShareControls />
        <CapacityBadge />
        <FeasibilityPanel />
        <div className="editor-panel__history">
          <button type="button" className="button" onClick={undo} disabled={!canUndo} title="Desfazer (Ctrl+Z)">
            ↶ Desfazer
          </button>
          <button type="button" className="button" onClick={redo} disabled={!canRedo} title="Refazer (Ctrl+Y)">
            Refazer ↷
          </button>
        </div>
      </header>

      <div className="editor-panel__body">
        <ClubIdentity />
        <CrestControls />
        <ShapeControls />

        <h2 className="editor-panel__title editor-panel__title--spaced">Anéis</h2>
        {tiers.length === 0 && <p className="editor-panel__empty">Nenhum anel ainda. Adicione o primeiro abaixo.</p>}
        {tiers.map((tier) => (
          <TierControls
            key={tier.id}
            tier={tier}
            below={tiers.find((other) => other.level === tier.level - 1)}
            tierCount={tiers.length}
            capacity={capacities.get(tier.id) ?? 0}
            boxCount={boxCounts[tier.id] ?? 0}
            isTop={tier.id === topId}
            expanded={expandedId === tier.id}
            onToggleExpanded={() => setExpandedId(expandedId === tier.id ? null : tier.id)}
          />
        ))}
        <button
          type="button"
          className="button button--primary editor-panel__add"
          onClick={handleAddTier}
          disabled={tiers.length >= MAX_TIERS}
        >
          + Adicionar anel
        </button>
        {tiers.length >= MAX_TIERS && <p className="editor-panel__note">Máximo de {MAX_TIERS} anéis.</p>}

        <StandFinishControls />
        <SeatTextControls />

        <RoofControls />
        <BroadcastControls />
        <PitchControls />
        <BenchControls />
        <ScreenControls />
        <CirculationControls />
        <LightingControls />
        <FacadeControls />
        <SurroundingsControls />
        <SiteControls />
        <QualityControls />
      </div>
    </aside>
  )
}
