// Texts shown in the interface that depend on the stadium data.

import type { Corner, SeatModel, SectionPlacement, Side } from '../core/spec'

/** Name shown for a tier, depending on its level and on how many tiers there are. */
export function tierName(level: number, tierCount: number): string {
  if (level === 0) return 'Anel inferior'
  if (level === tierCount - 1) return 'Anel superior'
  return 'Anel intermediário'
}

/** Name of a side or corner, as shown in the panel. North is behind one goal, east is a sideline. */
export function sectionName(placement: SectionPlacement): string {
  if (placement.kind === 'side') {
    const sides: Record<Side, string> = {
      north: 'Atrás do gol (norte)',
      south: 'Atrás do gol (sul)',
      east: 'Lateral (leste)',
      west: 'Lateral (oeste)',
    }
    return sides[placement.side]
  }
  const corners: Record<Corner, string> = {
    ne: 'Canto nordeste',
    nw: 'Canto noroeste',
    se: 'Canto sudeste',
    sw: 'Canto sudoeste',
  }
  return corners[placement.corner]
}

/** Shown when the stadium has no name. */
export const UNNAMED_STADIUM = 'Estádio sem nome'

/** Names of the seat models, as shown in the panel. */
export const SEAT_MODEL_NAMES: Record<SeatModel, string> = {
  simple: 'Simples',
  highBack: 'Encosto alto',
  armchair: 'Poltrona',
}
