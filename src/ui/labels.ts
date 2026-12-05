// Texts shown in the interface that depend on the stadium data.

/** Name shown for a tier, depending on its level and on how many tiers there are. */
export function tierName(level: number, tierCount: number): string {
  if (level === 0) return 'Anel inferior'
  if (level === tierCount - 1) return 'Anel superior'
  return 'Anel intermediário'
}
