// A small top-down map of the stadium: the field in the middle, the 4 sides and
// 4 corners around it as on/off buttons.
//
// Orientation (matches the 3D scene seen from above): north (+X) at the top,
// east (+Z) on the right, so the NE corner is top-right.

import { shapeHasCorners } from '../core/sectionPlan'
import type { Section, SectionPlacement, StadiumShape } from '../core/spec'

interface Cell {
  /** Placement this button controls; null = the field in the middle. */
  placement: SectionPlacement | null
  short: string
  long: string
}

const GRID: Cell[] = [
  { placement: { kind: 'corner', corner: 'nw' }, short: 'Canto', long: 'Canto noroeste' },
  { placement: { kind: 'side', side: 'north' }, short: 'Atrás do gol', long: 'Atrás do gol (norte)' },
  { placement: { kind: 'corner', corner: 'ne' }, short: 'Canto', long: 'Canto nordeste' },
  { placement: { kind: 'side', side: 'west' }, short: 'Lateral', long: 'Lateral (oeste)' },
  { placement: null, short: 'Campo', long: 'Campo' },
  { placement: { kind: 'side', side: 'east' }, short: 'Lateral', long: 'Lateral (leste)' },
  { placement: { kind: 'corner', corner: 'sw' }, short: 'Canto', long: 'Canto sudoeste' },
  { placement: { kind: 'side', side: 'south' }, short: 'Atrás do gol', long: 'Atrás do gol (sul)' },
  { placement: { kind: 'corner', corner: 'se' }, short: 'Canto', long: 'Canto sudeste' },
]

function samePlacement(a: SectionPlacement, b: SectionPlacement): boolean {
  return a.kind === 'side' ? b.kind === 'side' && a.side === b.side : b.kind === 'corner' && a.corner === b.corner
}

interface SectionTogglesProps {
  sections: Section[]
  /** Stadium shape: square corners look square; a rectangular stadium has no corners (buttons off). */
  shape: StadiumShape
  onToggle: (sectionId: string, enabled: boolean) => void
}

export default function SectionToggles({ sections, shape, onToggle }: SectionTogglesProps) {
  const cornersOpen = !shapeHasCorners(shape)
  return (
    <>
      <div className={`section-toggles section-toggles--${shape}`} role="group" aria-label="Lados e cantos deste anel">
        {GRID.map((cell, index) => {
          if (!cell.placement) {
            return (
              <div key={index} className="section-toggles__field" aria-hidden="true">
                {cell.short}
              </div>
            )
          }
          const placement = cell.placement
          const section = sections.find((s) => samePlacement(s.placement, placement))
          if (!section) return <div key={index} />
          const kind = placement.kind === 'corner' ? 'corner' : 'side'
          // Rectangular stadium: corners are always open. The choice is kept for the other shapes.
          const unavailable = kind === 'corner' && cornersOpen
          return (
            <button
              key={index}
              type="button"
              className={`section-toggles__button section-toggles__button--${kind}`}
              aria-pressed={unavailable ? false : section.enabled}
              disabled={unavailable}
              title={
                unavailable
                  ? `${cell.long}: cantos abertos no formato retangular`
                  : `${cell.long}: ${section.enabled ? 'ligado' : 'desligado'}`
              }
              aria-label={cell.long}
              onClick={() => onToggle(section.id, !section.enabled)}
            >
              {cell.short}
            </button>
          )
        })}
      </div>
      {cornersOpen && <p className="slider-control__hint">Cantos abertos no formato retangular.</p>}
    </>
  )
}
