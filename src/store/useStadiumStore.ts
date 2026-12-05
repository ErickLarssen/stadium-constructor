// Zustand store: holds the current StadiumSpec and the actions that change it.
// The scene and the UI read the spec from here; only these actions change it.
// Every action creates new objects instead of editing the old ones
// (immutable updates), so React knows exactly what changed.

import { create } from 'zustand'
import { createDefaultSpec, type StadiumSpec, type Tier } from '../core/spec'

/** Tier fields that can be edited directly (not the id or the sections list). */
export type TierChanges = Partial<Omit<Tier, 'id' | 'sections'>>

interface StadiumState {
  spec: StadiumSpec
  /** Replaces the whole spec (e.g. when loading one). */
  setSpec: (spec: StadiumSpec) => void
  /** Goes back to the default stadium. */
  resetSpec: () => void
  /** Changes some fields of one tier, e.g. updateTier('tier-0', { rows: 30 }). */
  updateTier: (tierId: string, changes: TierChanges) => void
  /** Turns one side or corner of a tier on or off. */
  setSectionEnabled: (tierId: string, sectionId: string, enabled: boolean) => void
}

export const useStadiumStore = create<StadiumState>()((set) => ({
  spec: createDefaultSpec(),

  setSpec: (spec) => set({ spec }),

  resetSpec: () => set({ spec: createDefaultSpec() }),

  updateTier: (tierId, changes) =>
    set((state) => ({
      spec: {
        ...state.spec,
        tiers: state.spec.tiers.map((tier) => (tier.id === tierId ? { ...tier, ...changes } : tier)),
      },
    })),

  setSectionEnabled: (tierId, sectionId, enabled) =>
    set((state) => ({
      spec: {
        ...state.spec,
        tiers: state.spec.tiers.map((tier) =>
          tier.id !== tierId
            ? tier
            : {
                ...tier,
                sections: tier.sections.map((section) =>
                  section.id === sectionId ? { ...section, enabled } : section,
                ),
              },
        ),
      },
    })),
}))
