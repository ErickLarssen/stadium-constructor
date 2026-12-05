// Zustand store: holds the current StadiumSpec, the undo/redo history and the
// actions that change the spec. The scene and the UI read the spec from here;
// only these actions change it.
// Every action creates new objects instead of editing the old ones
// (immutable updates), so React knows exactly what changed.

import { create } from 'zustand'
import { createHistory, recordChange, redo, undo, type History } from '../core/history'
import { createDefaultSpec, type Roof, type StadiumSpec, type Tier } from '../core/spec'
import { createLowerTier, createUpperTier, MAX_TIERS, nextTierId } from '../core/tierLimits'

/** Tier fields that can be edited directly (not the id, level or sections list). */
export type TierChanges = Partial<Omit<Tier, 'id' | 'level' | 'sections'>>

interface StadiumState {
  spec: StadiumSpec
  history: History<StadiumSpec>

  /** Replaces the whole spec and clears the history (e.g. when loading a stadium). */
  setSpec: (spec: StadiumSpec) => void
  /** Goes back to the default stadium (can be undone). */
  resetSpec: () => void
  /** Changes some fields of one tier, e.g. updateTier('tier-0', { rows: 30 }). */
  updateTier: (tierId: string, changes: TierChanges) => void
  /** Turns one side or corner of a tier on or off. */
  setSectionEnabled: (tierId: string, sectionId: string, enabled: boolean) => void
  /** Adds a tier on top (up to 3). With no tiers, adds a lower tier. */
  addTier: () => void
  /** Removes the top tier (only the top one: the others rest on the tiers below them). */
  removeTopTier: () => void
  /** Roof: none, partial (back half of the stands) or full. */
  setRoofCoverage: (coverage: Roof['coverage']) => void
  /** Roof color, e.g. "#d9d9d9". */
  setRoofColor: (color: string) => void
  undo: () => void
  redo: () => void
}

/** The tier with the highest level, or undefined if there are none. */
function topTier(spec: StadiumSpec): Tier | undefined {
  return spec.tiers.reduce<Tier | undefined>((top, tier) => (!top || tier.level > top.level ? tier : top), undefined)
}

export const useStadiumStore = create<StadiumState>()((set, get) => {
  /**
   * Applies a new spec and records the old one in the history.
   * `key` groups quick repeated changes of the same control into one undo step (null = never group).
   */
  function commit(next: StadiumSpec, key: string | null) {
    const { spec, history } = get()
    set({ spec: next, history: recordChange(history, spec, key, Date.now()) })
  }

  return {
    spec: createDefaultSpec(),
    history: createHistory(),

    setSpec: (spec) => set({ spec, history: createHistory() }),

    resetSpec: () => commit(createDefaultSpec(), null),

    updateTier: (tierId, changes) => {
      const { spec } = get()
      const key = `tier:${tierId}:${Object.keys(changes).sort().join(',')}`
      commit(
        { ...spec, tiers: spec.tiers.map((tier) => (tier.id === tierId ? { ...tier, ...changes } : tier)) },
        key,
      )
    },

    setSectionEnabled: (tierId, sectionId, enabled) => {
      const { spec } = get()
      commit(
        {
          ...spec,
          tiers: spec.tiers.map((tier) =>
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
        null,
      )
    },

    addTier: () => {
      const { spec } = get()
      if (spec.tiers.length >= MAX_TIERS) return
      const id = nextTierId(spec.tiers)
      const below = topTier(spec)
      const tier = below ? createUpperTier(below, id) : createLowerTier(id)
      commit({ ...spec, tiers: [...spec.tiers, tier] }, null)
    },

    removeTopTier: () => {
      const { spec } = get()
      const top = topTier(spec)
      if (!top) return
      commit({ ...spec, tiers: spec.tiers.filter((tier) => tier !== top) }, null)
    },

    setRoofCoverage: (coverage) => {
      const { spec } = get()
      if (spec.roof.coverage === coverage) return
      commit({ ...spec, roof: { ...spec.roof, coverage } }, null)
    },

    setRoofColor: (color) => {
      const { spec } = get()
      // Same key: moving around in the color picker counts as one undo step.
      commit({ ...spec, roof: { ...spec.roof, color } }, 'roof:color')
    },

    undo: () => {
      const { spec, history } = get()
      const result = undo(history, spec)
      if (result) set({ spec: result.value, history: result.history })
    },

    redo: () => {
      const { spec, history } = get()
      const result = redo(history, spec)
      if (result) set({ spec: result.value, history: result.history })
    },
  }
})
