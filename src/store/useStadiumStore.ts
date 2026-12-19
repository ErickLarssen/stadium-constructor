// Zustand store: holds the current StadiumSpec, the undo/redo history and the
// actions that change the spec. The scene and the UI read the spec from here;
// only these actions change it.
// Every action creates new objects instead of editing the old ones
// (immutable updates), so React knows exactly what changed.

import { clampFreePoint, defaultFreePoints, type FreeMirror, moveFreePoints } from '../core/freePlan'
import { fitToNorms as fitSpecToNorms, type NormFit } from '../core/normFix'
import { OVAL_EXPONENT } from '../core/superellipse'
import { streetLightsOn } from '../core/streetLights'
import { type BoardKind, DEFAULT_BOARDS, MAX_BOARD_TEXT_LENGTH, MAX_BOARD_TEXTS } from '../core/adBoards'
import type { EnvironmentChoice } from '../core/surroundings'
import { DEFAULT_ELEMENTS, SURROUNDING_ELEMENTS, type SurroundingElement } from '../core/surroundingElements'
import { floodlightTowersBlocker, lightBarsBlocker } from '../core/floodlights'
import { create } from 'zustand'
import { checkFeasibility, normBreaks } from '../core/feasibility'
import { useFeasibilityStore } from './useFeasibilityStore'
import { siteBlockText, siteOverflow, stadiumExtents, startingSite, STREET_RULE } from '../core/site'
import { siteInLimits, type SiteSize } from '../core/siteLimits'
import { applyRoofEntry, hasAnyRoof, roofEntryId } from '../core/catalog/roofEntries'
import { hasCrown } from '../core/catalog/roofs'
import { useNoticeStore } from './useNoticeStore'
import { createHistory, recordChange, redo, undo, type History } from '../core/history'
import type { WallProfile } from '../core/catalog/types'
import { limitRoofMove, type RoofLimit, roofMeasure, roofPointsOf } from '../core/roofLimits'
import { defaultRoofPoints, mirrorRoofPoints, moveRoofPoint, type RoofPointKind } from '../core/roofShape'
import { createDefaultSpec, type EndStyle, type PlacementKey, type Roof, type SeatModel, type SeatPattern, type TierBoxes, type RoofCoverage, type Section, type SectionBoxWall, type SectionOverride, type StadiumEnd, type StadiumShape, type StadiumSpec, type Tier, DEFAULT_GOALS, type GoalNetStyle, type Goals, type GrassPattern, type ExitKind, type FloodlightKind, type FacadePattern, type FacadeStyle, type TowerStyle, type DecorationChoice, type SignChoice, type StandFinish, type SeatText, SEAT_TEXT_MAX, SIGN_TEXT_MAX, FREE_PLAN_REACH, isFullRoof } from '../core/spec'
import { type TrackMode, trackMode, withFrontRing, withFrontRingSetback } from '../core/frontRing'
import { TIER_LIMITS } from '../core/tierLimits'
import { type Benches, type BenchStyle, benchesToTurnOn, withFittedBenches } from '../core/benches'
import { cleanInitials, type Crest, crestColors, defaultCrest } from '../core/crest'
import { createLowerTier, createUpperTier, MAX_TIERS, nextTierId } from '../core/tierLimits'
import { BOX_MIN_GAP } from '../core/tierLayout'
import { overrideFromTier } from '../core/sectionOverride'
import { BOOTH_COUNT } from '../core/broadcastGeometry'
import { DEFAULT_SCREENS, type ScreenContent, type ScreenPosition, type ScreenSize } from '../core/screens'

/** The three club colors. */
export type ClubColor = keyof StadiumSpec['meta']['colors']

/** Longest stadium or club name (same limit as the spec schema). */
export const MAX_NAME_LENGTH = 80

/** Tier fields that can be edited directly (not the id, level or sections list). */
export type TierChanges = Partial<Omit<Tier, 'id' | 'level' | 'sections'>>

interface StadiumState {
  spec: StadiumSpec
  history: History<StadiumSpec>
  /**
   * Goes up by 1 every time a WHOLE stadium arrives (opening the site, a link, "Novo estádio",
   * "Voltar ao meu estádio"). The scene uses it to frame the new stadium with the camera.
   * Small edits (sliders, colors) do not change it, so the camera never moves while you edit.
   */
  framingRequest: number

  /** Replaces the whole spec and clears the history (e.g. when loading a stadium). */
  setSpec: (spec: StadiumSpec) => void
  /** Goes back to the default stadium (can be undone). */
  resetSpec: () => void
  /** Replaces the whole stadium, as one step that can be undone (e.g. "Voltar ao meu estádio"). */
  loadSpec: (spec: StadiumSpec) => void
  /** Changes some fields of one tier, e.g. updateTier('tier-0', { rows: 30 }). */
  updateTier: (tierId: string, changes: TierChanges) => void
  /** Turns one side or corner of a tier on or off. */
  setSectionEnabled: (tierId: string, sectionId: string, enabled: boolean) => void
  /** Adds a tier on top (up to 3). With no tiers, adds a lower tier. */
  addTier: () => void
  /** Video screens: turn one position on or off (the last one off removes the screens). */
  setScreenPosition: (position: ScreenPosition, on: boolean) => void
  /** Video screens: size and what they show. */
  setScreenSize: (size: ScreenSize) => void
  setScreenContent: (content: ScreenContent) => void
  /** Outside exits at the four corners: none or helical ramps. */
  setExits: (exits: ExitKind) => void
  /** Surroundings (phase 20): the environment around the stadium; 'none' takes the surroundings out. */
  setEnvironment: (environment: EnvironmentChoice) => void
  /** The lot (phase 32): on with the stadium plan plus some room, or off. */
  setSite: (on: boolean) => void
  /** Sizes and position of the lot; a slider drag is one undo step. */
  updateSite: (change: Partial<SiteSize>) => void
  /** Phase 33: the outer fence or the turnstiles on or off (both off takes the operation out). */
  setOperation: (part: 'fence' | 'turnstiles' | 'teamBuses' | 'tvAndVip' | 'transport' | 'entrances' | 'furniture', on: boolean) => void
  /** Turns one element around the stadium (plaza, parking, streets, trees) on or off. */
  setSurroundingElement: (element: SurroundingElement, on: boolean) => void
  setFloodlights: (floodlights: FloodlightKind) => void
  /** Phase 39: the street lights on (the default) or off. */
  setStreetLights: (on: boolean) => void
  setFacadePattern: (pattern: FacadePattern) => void
  setFacadeStyle: (style: Exclude<FacadeStyle, 'catalog'>) => void
  /** A facade of the catalogue (core/catalog/facades.ts), with its own colors. */
  setFacadeDesign: (design: string) => void
  /** What the user changes in a catalogue facade; null goes back to the one of the design. */
  updateFacade: (change: { accent?: string | null; profile?: WallProfile | null; size?: number | null }) => void
  setTowerStyle: (style: TowerStyle) => void
  setDecoration: (theme: DecorationChoice) => void
  setSign: (sides: SignChoice) => void
  /**
   * Sign colors and texts (phase 27, step 5): null takes a color out (back to the default); an empty
   * text gives the side back the stadium name. A color drag is one undo step.
   */
  updateSign: (changes: { textColor?: string | null; background?: string | null; text?: { side: 'west' | 'north' | 'east' | 'south'; text: string } }) => void
  /**
   * Stand finish (phase 27, step 2): concrete color, parapet color, railing. null takes a choice out
   * (back to the default); without any choice left, the block goes away. A color drag is one undo step.
   */
  /**
   * Seat text (phase 27, step 3): changes to it (a new one starts from them), or null to take it out.
   * The text is cleaned (capitals, letters, digits and spaces, at most 12). Refused when it would sit
   * in the section of the crest mosaic.
   */
  updateSeatText: (changes: Partial<SeatText> | null) => void
  /**
   * "Ajustar às normas" (phase 27, step 7): the stadium brought inside the limits of the warnings,
   * changing as little as possible (core/normFix.ts), as ONE undo step. Returns what changed.
   */
  fitToNorms: () => NormFit
  updateStandFinish: (changes: { [K in keyof StandFinish]?: StandFinish[K] | null }) => void
  /** Substitutes' benches (phase 18): 'none' takes them out. */
  /** Crest (phase 19): a new one from the club name, or none (back to the provisional crest). */
  createCrest: () => void
  removeCrest: () => void
  /** Shape, pattern, initials (cleaned), symbol, or where else it shows (behind the goals, the roof, the LED facade). */
  updateCrest: (changes: Partial<Pick<Crest, 'shape' | 'pattern' | 'initials' | 'symbol' | 'goalEnds' | 'sides' | 'roof' | 'led' | 'seats'>>) => void
  /** One of the three colors (0 background, 1 pattern, 2 details); null = back to the club colors. */
  setCrestColor: (index: 0 | 1 | 2, color: string) => void
  resetCrestColors: () => void
  setBenchStyle: (style: 'none' | BenchStyle) => void
  setBenchSeats: (seats: number) => void
  setBenchSeatModel: (model: Benches['seatModel']) => void
  /** null = back to the club colors. */
  setBenchColor: (color: string | null) => void
  setBenchDistance: (distance: number) => void
  /** Why the last edit took the benches out (null = it did not). */
  benchesNotice: string | null
  /** null = back to the default color of the style. */
  setFacadeColor: (color: string | null) => void
  /** Vomitories (openings in the middle of the tiers) on every tier, or off. */
  setVomitories: (on: boolean) => void
  /** Removes the top tier (only the top one: the others rest on the tiers below them). */
  removeTopTier: () => void
  /** Shape of the whole stadium (all tiers): rounded, rectangular or square corners. */
  setStadiumShape: (shape: StadiumShape) => void
  /**
   * Free plan (phase 28, step 2): one control point moved (kept within reach), as one undo step
   * (the scene calls it once, when a drag ends). resetFreePoints: back to the starting points.
   */
  moveFreePoint: (index: number, point: readonly [number, number]) => void
  resetFreePoints: () => void
  /** Symmetry of the free plan for dragging (step 3); null = free. One undo step. */
  setFreeMirror: (mirror: FreeMirror | null) => void
  /** Oval only: extra meters behind the goals ("Espaço atrás dos gols"). Dragging the slider is one undo step. */
  setOvalEndSpace: (meters: number) => void
  /** Oval only (phase 25): exponent of the rings, 2 (ellipse) to 6; at 2 the field is removed (the oval of before). */
  setOvalExponent: (exponent: number) => void
  /** Style of one end (behind a goal): same as the stadium, straight with closed corners, or straight with open corners. */
  setEndStyle: (end: StadiumEnd, style: EndStyle) => void
  /** Oval only: athletics track on or off. */
  setTrackEnabled: (enabled: boolean) => void
  /** Color of the track surface. Moving around the color picker is one undo step. */
  setTrackColor: (color: string) => void
  /**
   * Oval only (phase 35): what is around the field. 'track' = athletics track; 'none' = no track;
   * 'ring' = no track and a new lower ring in front of the oval (core/frontRing.ts). One undo step.
   */
  setTrackMode: (mode: TrackMode) => void
  /** Distance from the field line to the first row of the new lower ring. Dragging the slider is one undo step. */
  setFrontRingSetback: (meters: number) => void
  /** Roof: none, partial (back half of the stands) or full. */
  setRoofCoverage: (coverage: Roof['coverage']) => void
  /** Coverage of one section (e.g. "south"); null = follow the whole-stadium coverage again. */
  setSectionRoofCoverage: (key: PlacementKey, coverage: RoofCoverage | null) => void
  /** Roof style. Choosing the membrane with the default grey turns the roof white (fabric). */
  /** A roof of the gallery, by its id (core/catalog/roofEntries.ts). updateRoofDesign changes the colors of a design (null = back to its own). */
  pickRoof: (id: string) => void
  updateRoofDesign: (change: { main?: string | null; accent?: string | null }) => void
  /** Roof material: opaque or translucent. */
  setRoofMaterial: (material: 'opaque' | 'translucent') => void
  /** Roof per tier: how many tiers from the top the roof reaches (1 or 2), or null for all of them. */
  setRoofReach: (reach: number | null) => void
  /** Retractable roof over the field: on (closed at first) or off. */
  setRetractable: (on: boolean) => void
  /** Opens or closes the retractable roof (the scene animates the panels). */
  setRoofClosed: (closed: boolean) => void
  /** Exposed roof structure: none, trusses or masts with cables. */
  setRoofStructure: (structure: 'none' | 'truss' | 'masts') => void
  /**
   * Phase 30: one point of the roof (inner edge, eaves or height), in meters from the plain roof; its
   * mirror points follow. It stops at the limit of a real roof: the answer says which one stopped it.
   * Moving one slider is one undo step.
   */
  setRoofPoint: (kind: RoofPointKind, index: number, value: number) => RoofLimit | null
  /** Symmetry of the roof points; null = each point alone. */
  setRoofMirror: (mirror: FreeMirror | null) => void
  /** Back to the plain roof. */
  resetRoofPoints: () => void
  /** Roof color, e.g. "#d9d9d9". */
  setRoofColor: (color: string) => void
  /** Dressing-room tunnel under the lower tier: fixed, retractable, or null for none. */
  setTunnelKind: (kind: 'fixed' | 'retractable' | null) => void
  /** Where the tunnel comes out: middle of the main side, or the diagonal of the south-west corner. */
  setTunnelPosition: (position: 'side' | 'corner') => void
  /** Mowing pattern of the grass. */
  setGrassPattern: (pattern: GrassPattern) => void
  /** Ad boards around the field: static, LED, or null for none (they start with sample texts). */
  setBoardsKind: (kind: BoardKind | null) => void
  /** Changes one ad text (trimmed, at most MAX_BOARD_TEXT_LENGTH letters; an empty text is ignored). */
  setBoardText: (index: number, text: string) => void
  /** Adds an ad text (up to MAX_BOARD_TEXTS). */
  addBoardText: () => void
  /** Removes an ad text (at least one stays). */
  removeBoardText: (index: number) => void
  /** Background or text color of the boards. Moving around in the color picker is one undo step. */
  setBoardColor: (which: 'background' | 'textColor', color: string) => void
  /** LED strips on the front of the upper tiers (only with ad boards on). */
  setTierStrips: (on: boolean) => void
  /** Goal net style: box (rectangular) or veil (véu de noiva). */
  setGoalNetStyle: (netStyle: GoalNetStyle) => void
  /** Goal net color. Moving around in the color picker is one undo step. */
  setGoalNetColor: (netColor: string) => void
  /** Stadium name, e.g. "Arena Nova" (cut to MAX_NAME_LENGTH letters). */
  setStadiumName: (name: string) => void
  /** Club name (cut to MAX_NAME_LENGTH letters). */
  setClubName: (name: string) => void
  /** One of the club colors: primary (outside walls), secondary (front wall) or seat (default seat color). */
  setClubColor: (which: ClubColor, color: string) => void
  /** Seat color of one side or corner of a tier; null = back to the default seat color. */
  setSectionSeatColor: (tierId: string, sectionId: string, color: string | null) => void
  /** Sector type of one side or corner of a tier: popular (default) or vip. */
  setSectionSeating: (tierId: string, sectionId: string, seating: 'popular' | 'vip' | 'standing') => void
  /** Seat model of one side or corner (outside the tribune); null = the sector type's default. */
  setSectionSeatModel: (tierId: string, sectionId: string, model: SeatModel | null) => void
  /**
   * Phase 26: mark a straight side as different (on = it starts with the tier's own values) or back to
   * the tier (off = the override is removed).
   */
  setSectionOverrideOn: (tierId: string, sectionId: string, on: boolean) => void
  /**
   * Phase 26: "paredão de camarotes" behind a straight side; null = none. Turning it on turns off that
   * side in the tiers above (the wall takes their place) and turning it off turns them back on, in the
   * same undo step. Changing the floors or the style of a wall: dragging is one undo step.
   */
  setSectionBoxWall: (tierId: string, sectionId: string, wall: SectionBoxWall | null) => void
  /** Phase 26: change some of a side's own values. Dragging the same slider is one undo step. */
  setSectionOverride: (tierId: string, sectionId: string, changes: Partial<SectionOverride>) => void
  /** Tribuna de honra of one straight side: its width in meters, or null to remove it. Dragging is one undo step. */
  setSectionTribune: (tierId: string, sectionId: string, width: number | null) => void
  /** Seat color of a whole tier; null = back to the club seat color. Moving around the color picker is one undo step. */
  setTierSeatColor: (tierId: string, color: string | null) => void
  /**
   * Seat pattern of a whole tier; null = plain color. Changing only the colors or the band
   * size of the same pattern groups into one undo step; changing the kind is its own step.
   */
  setTierSeatPattern: (tierId: string, pattern: SeatPattern | null) => void
  /** Seat color of the tribuna de honra of a side; null = back to the club secondary color. */
  setTribuneColor: (tierId: string, sectionId: string, color: string | null) => void
  /**
   * Boxes (camarotes) under an upper tier; null = no boxes. Turning them on lifts the gap
   * above the tier below to at least 4 m (3 m of box + 1 m of concrete), in the same undo step.
   */
  setTierBoxes: (tierId: string, boxes: TierBoxes | null) => void
  /** TV booths: put them on this tier (taken off any other tier), or null to remove them. */
  setBroadcastTier: (tierId: string | null) => void
  /** Number of TV booths (4 to 20). Dragging the slider is one undo step. */
  setBroadcastBooths: (booths: number) => void
  undo: () => void
  redo: () => void
}

/** The spec with these goals; back to the defaults, the block is dropped (keeps the link small). */
function withGoals(spec: StadiumSpec, goals: Goals): StadiumSpec {
  const { goals: _old, ...rest } = spec
  const isDefault = goals.netStyle === DEFAULT_GOALS.netStyle && goals.netColor === DEFAULT_GOALS.netColor
  return isDefault ? rest : { ...rest, goals }
}

/** The default roof color (grey) and the color a membrane roof gets instead (white fabric). */

/** The tier with the highest level, or undefined if there are none. */
/** Applies a change to one section of one tier, keeping everything else. */
function mapSection(spec: StadiumSpec, tierId: string, sectionId: string, change: (section: Section) => Section): StadiumSpec {
  return {
    ...spec,
    tiers: spec.tiers.map((tier) =>
      tier.id !== tierId
        ? tier
        : { ...tier, sections: tier.sections.map((section) => (section.id === sectionId ? change(section) : section)) },
    ),
  }
}

function topTier(spec: StadiumSpec): Tier | undefined {
  return spec.tiers.reduce<Tier | undefined>((top, tier) => (!top || tier.level > top.level ? tier : top), undefined)
}

/** How long the "Seguir normas" refusal stays on screen. */
const NORM_NOTICE_MS = 6000

/** A seat text as the spec takes it: capitals, letters, digits and single spaces, at most SEAT_TEXT_MAX. */
export function cleanSeatText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/ +/g, ' ')
    .trimStart()
    .slice(0, SEAT_TEXT_MAX)
}

export const useStadiumStore = create<StadiumState>()((set, get) => {
  /**
   * Applies a new spec and records the old one in the history.
   * `key` groups quick repeated changes of the same control into one undo step (null = never group).
   * With "Seguir normas" on (phase 23), an edit that creates or worsens a norm warning is refused and
   * explained in a notice; `free` skips that check (templates, a new stadium: they always open).
   */
  function commit(next: StadiumSpec, key: string | null, free = false) {
    const { spec, history } = get()
    const { spec: fixed, dropped } = withFittedBenches(withoutBrokenFloodlights(withoutBrokenHalo(next)))
    // The lot (phase 32): a change that makes the stadium pass it is not made (one that already
    // passes it can only get better).
    if (fixed.site) {
      const after = siteOverflow(fixed)
      if (after > 0.05 && after > siteOverflow(spec) + 0.05) {
        const rule = fixed.site.streets?.length ? STREET_RULE : ''
        useNoticeStore.getState().show({
          message: `Não cabe no lote: ${siteBlockText(fixed)}.${rule} Aumente o lote ou mude a posição do estádio na seção Terreno.`,
          tone: 'warning',
          autoHideMs: NORM_NOTICE_MS,
        })
        return
      }
    }
    if (!free && useFeasibilityStore.getState().followNorms) {
      const [broken] = normBreaks(checkFeasibility(spec), checkFeasibility(fixed))
      if (broken) {
        useNoticeStore.getState().show({
          message: `Seguindo as normas, essa mudança não foi feita. ${broken.message} Desligue "Seguir normas" para passar do limite.`,
          tone: 'warning',
          autoHideMs: NORM_NOTICE_MS,
        })
        return
      }
    }
    set({ spec: fixed, history: recordChange(history, spec, key, Date.now()), benchesNotice: dropped })
  }

  return {
    spec: createDefaultSpec(),
    history: createHistory(),
    framingRequest: 0,
    benchesNotice: null,

    setSpec: (spec) => set((state) => ({ spec, history: createHistory(), framingRequest: state.framingRequest + 1, benchesNotice: null })),

    resetSpec: () => {
      commit(createDefaultSpec(), null, true)
      set((state) => ({ framingRequest: state.framingRequest + 1 }))
    },

    loadSpec: (spec) => {
      commit(spec, null, true)
      set((state) => ({ framingRequest: state.framingRequest + 1 }))
    },

    updateTier: (tierId, changes) => {
      let { spec } = get()
      const target = spec.tiers.find((tier) => tier.id === tierId)
      // Phase 42: the remodeled lower ring calculates its own rows, steps and height. Only the nearest
      // distance can be asked for (the ring is built again); the other measures are not taken.
      if (target?.level === 0 && spec.layout.frontRing?.oval) {
        const { setback, rows: _r, rake: _k, riserHeight: _h, topRiserHeight: _t, cValue: _c, rowDepth: _d, baseHeight: _b, ...rest } = changes
        const nearest = setback === undefined ? undefined : Math.min(TIER_LIMITS.lowerSetback.max, Math.max(spec.field.runoff, setback))
        const moved = nearest !== undefined && nearest !== spec.layout.frontRing.setback
        if (!moved && Object.keys(rest).length === 0) return
        if (moved) spec = withFrontRingSetback(spec, nearest)
        changes = rest
      }
      const key = `tier:${tierId}:${Object.keys(changes).sort().join(',')}`
      commit(
        { ...spec, tiers: spec.tiers.map((tier) => (tier.id === tierId ? { ...tier, ...changes } : tier)) },
        key,
      )
    },

    setSectionEnabled: (tierId, sectionId, enabled) => {
      const { spec } = get()
      commit(mapSection(spec, tierId, sectionId, (section) => ({ ...section, enabled })), null)
    },

    addTier: () => {
      const { spec } = get()
      if (spec.tiers.length >= MAX_TIERS) return
      const id = nextTierId(spec.tiers)
      const below = topTier(spec)
      const created = below ? createUpperTier(below, id) : createLowerTier(id)
      // A new tier follows the vomitories of the tier below.
      const tier = below?.vomitories ? { ...created, vomitories: true as const } : created
      commit({ ...spec, tiers: [...spec.tiers, tier] }, null)
    },

    setScreenPosition: (position, on) => {
      const { spec } = get()
      const current = spec.screens ?? DEFAULT_SCREENS
      const has = spec.screens?.positions.includes(position) ?? false
      if (has === on) return
      // The halo and the LED ring hang in the same place: turning one on turns the other off.
      const other = position === 'halo' ? 'ring' : position === 'ring' ? 'halo' : null
      const positions = on
        ? [...(spec.screens?.positions ?? []).filter((p) => p !== other), position]
        : current.positions.filter((p) => p !== position)
      const { screens: _old, ...rest } = spec
      commit(positions.length === 0 ? rest : { ...rest, screens: { ...current, positions } }, null)
    },

    setScreenSize: (size) => {
      const { spec } = get()
      if (!spec.screens || spec.screens.size === size) return
      commit({ ...spec, screens: { ...spec.screens, size } }, null)
    },

    setScreenContent: (content) => {
      const { spec } = get()
      if (!spec.screens || spec.screens.content === content) return
      commit({ ...spec, screens: { ...spec.screens, content } }, null)
    },

    setExits: (exits) => {
      const { spec } = get()
      if ((spec.exits ?? 'none') === exits) return
      const { exits: _old, ...rest } = spec
      commit(exits === 'none' ? rest : { ...rest, exits }, null)
    },

    setSite: (on) => {
      const { spec } = get()
      if (on === (spec.site !== undefined)) return
      if (on) {
        commit({ ...spec, site: startingSite(stadiumExtents(spec)) }, null)
      } else {
        const { site: _site, ...rest } = spec
        commit(rest, null)
      }
    },

    updateSite: (change) => {
      const { spec } = get()
      if (!spec.site) return
      const site = { ...spec.site, ...change }
      if (!siteInLimits(site) || JSON.stringify(site) === JSON.stringify(spec.site)) return
      commit({ ...spec, site }, `site:${Object.keys(change).join()}`)
    },

    setOperation: (part, on) => {
      const { spec } = get()
      const current = spec.operation ?? { fence: false, turnstiles: false }
      if ((current[part] ?? false) === on) return
      const operation = { ...current, [part]: on }
      const { operation: _old, ...rest } = spec
      const any = operation.fence || operation.turnstiles || operation.teamBuses || operation.tvAndVip || operation.transport || operation.entrances || operation.furniture
      commit(any ? { ...rest, operation } : rest, null)
    },

    setEnvironment: (environment) => {
      const { spec } = get()
      if ((spec.surroundings?.environment ?? 'none') === environment) return
      const { surroundings: _old, ...rest } = spec
      // A new environment comes with the elements that suit it.
      commit(environment === 'none' ? rest : { ...rest, surroundings: { environment, elements: [...DEFAULT_ELEMENTS[environment]] } }, null)
    },

    setSurroundingElement: (element, on) => {
      const { spec } = get()
      const surroundings = spec.surroundings
      if (!surroundings) return
      const now = surroundings.elements ?? []
      if (now.includes(element) === on) return
      // Kept in the order of the panel.
      const elements = SURROUNDING_ELEMENTS.filter((e) => (e === element ? on : now.includes(e)))
      commit({ ...spec, surroundings: { ...surroundings, elements } }, null)
    },

    setFloodlights: (floodlights) => {
      const { spec } = get()
      if ((spec.lighting?.floodlights ?? 'none') === floodlights) return
      if (floodlights === 'towers' && floodlightTowersBlocker(spec) !== null) return
      if (floodlights === 'bars' && lightBarsBlocker(spec) !== null) return
      const { floodlights: _old, ...others } = spec.lighting ?? {}
      commit(withLighting(spec, floodlights === 'none' ? others : { ...others, floodlights }), null)
    },

    setFacadeStyle: (style) => {
      const { spec } = get()
      if ((spec.facade?.style ?? 'none') === style) return
      const { facade: old, ...rest } = spec
      // The chosen color stays when the style changes.
      commit(style === 'none' ? rest : { ...rest, facade: { style, ...(old?.color ? { color: old.color } : {}) } }, null)
    },

    setFacadeDesign: (design) => {
      const { spec } = get()
      if (spec.facade?.design === design) return
      commit({ ...spec, facade: { style: 'catalog', design } }, null)
    },

    updateFacade: (change) => {
      const { spec } = get()
      if (spec.facade?.style !== 'catalog') return
      const facade = { ...spec.facade }
      for (const key of ['accent', 'profile', 'size'] as const) {
        const value = change[key]
        if (value === null) delete facade[key]
        else if (value !== undefined) Object.assign(facade, { [key]: value })
      }
      commit({ ...spec, facade }, `facade:${Object.keys(change).join()}`)
    },

    createCrest: () => {
      const { spec } = get()
      if (spec.crest) return
      commit({ ...spec, crest: defaultCrest(spec.meta.clubName) }, null)
    },

    removeCrest: () => {
      const { spec } = get()
      if (!spec.crest) return
      const { crest: _old, ...rest } = spec
      commit(rest, null)
    },

    updateCrest: (changes) => {
      const { spec } = get()
      if (!spec.crest) return
      const clean = changes.initials === undefined ? changes : { ...changes, initials: cleanInitials(changes.initials) }
      const next = { ...spec.crest, ...clean }
      if ((Object.keys(clean) as (keyof typeof clean)[]).every((key) => spec.crest![key] === next[key])) return
      // Never in the section of the seat text (phase 27, step 3).
      if (next.seats && spec.seatText && next.seats.side === spec.seatText.side && next.seats.tier === spec.seatText.tier) return
      commit({ ...spec, crest: next }, null)
    },

    setCrestColor: (index, color) => {
      const { spec } = get()
      if (!spec.crest) return
      const colors = [...crestColors(spec.crest, spec.meta.colors)] as [string, string, string]
      if (colors[index] === color) return
      colors[index] = color
      commit({ ...spec, crest: { ...spec.crest, colors } }, `crest:color:${index}`)
    },

    resetCrestColors: () => {
      const { spec } = get()
      if (!spec.crest?.colors) return
      const { colors: _old, ...crest } = spec.crest
      commit({ ...spec, crest }, null)
    },

    setBenchStyle: (style) => {
      const { spec } = get()
      if ((spec.benches?.style ?? 'none') === style) return
      const { benches: old, ...rest } = spec
      if (style === 'none') return commit(rest, null)
      // Keep the other choices when changing style; the new style must be possible here.
      const next = old ? { ...old, style } : benchesToTurnOn(spec, style).benches
      if (!next || withFittedBenches({ ...rest, benches: next }).dropped) return
      commit({ ...rest, benches: next }, null)
    },

    setBenchSeats: (seats) => {
      const { spec } = get()
      if (!spec.benches || spec.benches.seats === seats) return
      commit({ ...spec, benches: { ...spec.benches, seats } }, 'benches:seats')
    },

    setBenchSeatModel: (seatModel) => {
      const { spec } = get()
      if (!spec.benches || spec.benches.seatModel === seatModel) return
      commit({ ...spec, benches: { ...spec.benches, seatModel } }, null)
    },

    setBenchColor: (color) => {
      const { spec } = get()
      if (!spec.benches || (spec.benches.color ?? null) === color) return
      const { color: _old, ...benches } = spec.benches
      commit({ ...spec, benches: color ? { ...benches, color } : benches }, 'benches:color')
    },

    setBenchDistance: (distance) => {
      const { spec } = get()
      if (!spec.benches || spec.benches.distance === distance) return
      commit({ ...spec, benches: { ...spec.benches, distance } }, 'benches:distance')
    },

    fitToNorms: () => {
      const { spec } = get()
      const fit = fitSpecToNorms(spec)
      if (fit.changes.length > 0) commit(fit.spec, null, true)
      return fit
    },

    updateSeatText: (changes) => {
      const { spec } = get()
      if (changes === null) {
        if (!spec.seatText) return
        const { seatText: _old, ...rest } = spec
        commit(rest, null)
        return
      }
      const next: SeatText = { text: 'CLUBE', side: 'east', tier: 0, ...spec.seatText, ...changes }
      next.text = cleanSeatText(next.text)
      if (next.text === '') return
      const mosaic = spec.crest?.seats
      if (mosaic && mosaic.side === next.side && mosaic.tier === next.tier) return
      if (JSON.stringify(next) === JSON.stringify(spec.seatText)) return
      commit({ ...spec, seatText: next }, changes.text !== undefined ? 'seatText:text' : changes.color !== undefined ? 'seatText:color' : null)
    },

    updateStandFinish: (changes) => {
      const { spec } = get()
      const next: StandFinish = { ...spec.standFinish }
      for (const [key, value] of Object.entries(changes) as [keyof StandFinish, string | null | undefined][]) {
        if (value === undefined) continue
        if (value === null) delete next[key]
        else Object.assign(next, { [key]: value })
      }
      if (JSON.stringify(next) === JSON.stringify(spec.standFinish ?? {})) return
      const { standFinish: _old, ...rest } = spec
      commit(Object.keys(next).length === 0 ? rest : { ...rest, standFinish: next }, `standFinish:${Object.keys(changes).join(',')}`)
    },

    setSign: (sides) => {
      const { spec } = get()
      if ((spec.sign?.sides ?? 'none') === sides) return
      const { sign: _old, ...rest } = spec
      // Colors and texts stay when only the sides change (phase 27, step 5).
      commit(sides === 'none' ? rest : { ...rest, sign: { ...spec.sign, sides } }, null)
    },

    updateSign: (changes) => {
      const { spec } = get()
      if (!spec.sign) return
      const next = { ...spec.sign }
      if (changes.textColor !== undefined) {
        if (changes.textColor === null) delete next.textColor
        else next.textColor = changes.textColor
      }
      if (changes.background !== undefined) {
        if (changes.background === null) delete next.background
        else next.background = changes.background
      }
      if (changes.text) {
        const { side, text } = changes.text
        const texts = { ...next.texts }
        const clean = text.slice(0, SIGN_TEXT_MAX)
        if (clean.trim() === '') delete texts[side]
        else texts[side] = clean
        if (Object.keys(texts).length === 0) delete next.texts
        else next.texts = texts
      }
      if (JSON.stringify(next) === JSON.stringify(spec.sign)) return
      const key = changes.textColor !== undefined ? 'sign:textColor' : changes.background !== undefined ? 'sign:background' : null
      commit({ ...spec, sign: next }, key)
    },

    setDecoration: (theme) => {
      const { spec } = get()
      if ((spec.decoration?.theme ?? 'none') === theme) return
      const { decoration: _old, ...rest } = spec
      commit(theme === 'none' ? rest : { ...rest, decoration: { theme } }, null)
    },

    setTowerStyle: (style) => {
      const { spec } = get()
      if ((spec.towers?.style ?? 'none') === style) return
      const { towers: _old, ...rest } = spec
      commit(style === 'none' ? rest : { ...rest, towers: { style } }, null)
    },

    setFacadeColor: (color) => {
      const { spec } = get()
      if (!spec.facade || (spec.facade.color ?? null) === color) return
      const { color: _old, ...facade } = spec.facade
      commit({ ...spec, facade: color ? { ...facade, color } : facade }, 'facade:color')
    },

    setStreetLights: (on) => {
      const { spec } = get()
      if (streetLightsOn(spec) === on) return
      const { streetLights: _old, ...others } = spec.lighting ?? {}
      commit(withLighting(spec, on ? others : { ...others, streetLights: false }), null)
    },

    setFacadePattern: (pattern) => {
      const { spec } = get()
      if ((spec.lighting?.facade?.pattern ?? 'none') === pattern) return
      const { facade: _old, ...others } = spec.lighting ?? {}
      commit(withLighting(spec, pattern === 'none' ? others : { ...others, facade: { pattern } }), null)
    },

    setVomitories: (on) => {
      const { spec } = get()
      if (spec.tiers.length === 0 || spec.tiers.every((t) => (t.vomitories ?? false) === on)) return
      const tiers = spec.tiers.map((t) => {
        const { vomitories: _old, ...rest } = t
        return on ? { ...rest, vomitories: true as const } : rest
      })
      commit({ ...spec, tiers }, null)
    },

    removeTopTier: () => {
      const { spec } = get()
      const top = topTier(spec)
      if (!top) return
      commit({ ...spec, tiers: spec.tiers.filter((tier) => tier !== top) }, null)
    },

    setStadiumShape: (shape) => {
      const { spec } = get()
      if (spec.layout.shape === shape) return
      // Only the shape changes: corner on/off choices are kept, so going back restores them.
      // The free plan (phase 28) starts from the field outline the first time (its points are kept after).
      // New free plans start symmetric in both directions (step 3).
      const free = shape === 'free' && !spec.layout.free ? { free: { points: defaultFreePoints(spec.field), mirror: 'both' as const } } : {}
      commit({ ...spec, layout: { ...spec.layout, shape, ...free } }, null)
    },

    moveFreePoint: (index, point) => {
      const { spec } = get()
      const points = spec.layout.free?.points
      if (!points || index < 0 || index >= points.length) return
      const next = clampFreePoint(point, FREE_PLAN_REACH)
      // With a symmetry (step 3), its mirror points follow.
      const mirror = spec.layout.free?.mirror
      const moved = moveFreePoints(points, index, next, mirror)
      if (JSON.stringify(moved) === JSON.stringify(points)) return
      commit({ ...spec, layout: { ...spec.layout, free: { ...spec.layout.free, points: moved } } }, null)
    },

    resetFreePoints: () => {
      const { spec } = get()
      if (!spec.layout.free) return
      const points = defaultFreePoints(spec.field)
      if (JSON.stringify(points) === JSON.stringify(spec.layout.free.points)) return
      commit({ ...spec, layout: { ...spec.layout, free: { ...spec.layout.free, points } } }, null)
    },

    setFreeMirror: (mirror) => {
      const { spec } = get()
      const free = spec.layout.free
      if (!free || (free.mirror ?? null) === mirror) return
      const { mirror: _old, ...rest } = free
      commit({ ...spec, layout: { ...spec.layout, free: mirror ? { ...rest, mirror } : rest } }, null)
    },

    setOvalEndSpace: (meters) => {
      const { spec } = get()
      const ovalEndSpace = Math.min(100, Math.max(0, meters))
      commit({ ...spec, layout: { ...spec.layout, ovalEndSpace } }, 'layout:ovalEndSpace')
    },

    setOvalExponent: (exponent) => {
      const { spec } = get()
      const n = Math.min(OVAL_EXPONENT.max, Math.max(OVAL_EXPONENT.ellipse, exponent))
      const { ovalExponent: _old, ...layout } = spec.layout
      // At 2 the field is left out: the stadium is exactly the oval of before (and the link is shorter).
      const next = n === OVAL_EXPONENT.ellipse ? layout : { ...layout, ovalExponent: n }
      commit({ ...spec, layout: next }, 'layout:ovalExponent')
    },

    setEndStyle: (end, style) => {
      const { spec } = get()
      const ends = spec.layout.ends ?? { north: 'same', south: 'same' }
      if (ends[end] === style) return
      const next = { ...ends, [end]: style }
      // Both ends "same": drop the field (keeps the stadium and its link small).
      const { ends: _old, ...layout } = spec.layout
      const both = next.north === 'same' && next.south === 'same'
      commit({ ...spec, layout: both ? layout : { ...layout, ends: next } }, null)
    },

    setTrackEnabled: (enabled) => {
      const { spec } = get()
      if (spec.layout.track.enabled === enabled) return
      commit({ ...spec, layout: { ...spec.layout, track: { ...spec.layout.track, enabled } } }, null)
    },

    setTrackMode: (mode) => {
      const { spec } = get()
      if (spec.layout.shape !== 'oval' || trackMode(spec) === mode) return
      // Back to the plain oval first (the ring gives the track and the tier height back), then the choice.
      const plain = withFrontRing(spec, false)
      const withTrack = { ...plain, layout: { ...plain.layout, track: { ...plain.layout.track, enabled: mode !== 'none' } } }
      commit(mode === 'ring' ? withFrontRing(withTrack, true) : withTrack, null)
    },

    setFrontRingSetback: (meters) => {
      const { spec } = get()
      const ring = spec.layout.frontRing
      if (!ring) return
      const setback = Math.min(TIER_LIMITS.lowerSetback.max, Math.max(spec.field.runoff, meters))
      if (setback === ring.setback) return
      // Phase 42: the lower tier is rebuilt from the old oval with the new front.
      commit(withFrontRingSetback(spec, setback), 'layout:frontRingSetback')
    },

    setTrackColor: (color) => {
      const { spec } = get()
      commit({ ...spec, layout: { ...spec.layout, track: { ...spec.layout.track, color } } }, 'layout:trackColor')
    },

    setRoofCoverage: (coverage) => {
      const { spec } = get()
      if (spec.roof.coverage === coverage) return
      commit({ ...spec, roof: { ...spec.roof, coverage } }, null)
    },

    setSectionRoofCoverage: (key, coverage) => {
      const { spec } = get()
      const current = spec.roof.sectionCoverage ?? {}
      if ((current[key] ?? null) === coverage) return
      const { [key]: _removed, ...others } = current
      const sectionCoverage = coverage === null ? others : { ...others, [key]: coverage }
      // No section with its own coverage: drop the field (keeps the stadium and its link small).
      const { sectionCoverage: _old, ...roof } = spec.roof
      commit(
        { ...spec, roof: Object.keys(sectionCoverage).length > 0 ? { ...roof, sectionCoverage } : roof },
        null,
      )
    },

    pickRoof: (id) => {
      const { spec } = get()
      if (hasAnyRoof(spec.roof) && roofEntryId(spec.roof) === id) return
      const roof = applyRoofEntry(spec.roof, id)
      if (roof === spec.roof) return
      if (spec.roof.retractable && !roof.retractable) {
        const message = hasCrown(roof)
          ? 'A cobertura retrátil saiu: a estrutura alta deste modelo ocupa o lugar dela.'
          : 'A cobertura retrátil saiu com a troca de modelo. Para voltar, marque "Cobertura retrátil sobre o campo".'
        useNoticeStore.getState().show({ message, tone: 'info', autoHideMs: NORM_NOTICE_MS })
      }
      commit({ ...spec, roof }, null)
    },

    updateRoofDesign: (change) => {
      const { spec } = get()
      if (spec.roof.style !== 'catalog') return
      const roof = { ...spec.roof }
      for (const key of ['main', 'accent'] as const) {
        const value = change[key]
        if (value === null) delete roof[key]
        else if (value !== undefined) roof[key] = value
      }
      commit({ ...spec, roof }, `roof:design:${Object.keys(change).join()}`)
    },

    setRoofReach: (reach) => {
      const { spec } = get()
      if ((spec.roof.reach ?? null) === reach) return
      // All tiers is the default: drop the field (keeps the stadium and its link small).
      const { reach: _old, ...roof } = spec.roof
      commit({ ...spec, roof: reach === null ? roof : { ...roof, reach } }, null)
    },

    setRetractable: (on) => {
      const { spec } = get()
      if ((spec.roof.retractable !== undefined) === on || (on && hasCrown(spec.roof))) return
      const { retractable: _old, ...roof } = spec.roof
      commit({ ...spec, roof: on ? { ...roof, retractable: { closed: true } } : roof }, null)
    },

    setRoofClosed: (closed) => {
      const { spec } = get()
      if (!spec.roof.retractable || spec.roof.retractable.closed === closed) return
      commit({ ...spec, roof: { ...spec.roof, retractable: { closed } } }, null)
    },

    setRoofStructure: (structure) => {
      const { spec } = get()
      if ((spec.roof.structure ?? 'none') === structure) return
      // None is the default: drop the field (keeps the stadium and its link small).
      const { structure: _old, ...roof } = spec.roof
      commit({ ...spec, roof: structure === 'none' ? roof : { ...roof, structure } }, null)
    },

    setRoofPoint: (kind, index, value) => {
      const { spec } = get()
      const before = roofPointsOf(spec)
      // Step 2: the point stops at the limit of a real roof (core/roofLimits.ts).
      const measure = roofMeasure(spec)
      const limited = measure ? limitRoofMove(measure, before, kind, index, value) : { value, reason: null }
      const points = moveRoofPoint(before, kind, index, limited.value)
      if (points[kind].some((v, i) => v !== before[kind][i])) commit({ ...spec, roof: { ...spec.roof, points } }, `roof:points:${kind}:${index}`)
      return limited.reason
    },

    setRoofMirror: (mirror) => {
      const { spec } = get()
      const before = spec.roof.points ?? defaultRoofPoints()
      if ((before.mirror ?? null) === mirror) return
      commit({ ...spec, roof: { ...spec.roof, points: mirrorRoofPoints(before, mirror ?? undefined) } }, null)
    },

    resetRoofPoints: () => {
      const { spec } = get()
      if (!spec.roof.points) return
      const { points: _old, ...roof } = spec.roof
      commit({ ...spec, roof }, null)
    },

    setRoofMaterial: (material) => {
      const { spec } = get()
      if ((spec.roof.material ?? 'opaque') === material) return
      // Opaque is the default: drop the field (keeps the stadium and its link small).
      const { material: _old, ...roof } = spec.roof
      commit({ ...spec, roof: material === 'opaque' ? roof : { ...roof, material } }, null)
    },

    setTunnelKind: (kind) => {
      const { spec } = get()
      const lower = spec.tiers.find((t) => t.level === 0)
      if (!lower || (lower.tunnel?.kind ?? null) === kind) return
      const position = lower.tunnel?.position ?? 'side'
      const tiers = spec.tiers.map((t) => {
        if (t.id !== lower.id) return t
        const { tunnel: _old, ...rest } = t
        return kind === null ? rest : { ...rest, tunnel: { kind, position } }
      })
      commit({ ...spec, tiers }, null)
    },

    setTunnelPosition: (position) => {
      const { spec } = get()
      const lower = spec.tiers.find((t) => t.level === 0)
      if (!lower?.tunnel || lower.tunnel.position === position) return
      const tunnel = { ...lower.tunnel, position }
      commit({ ...spec, tiers: spec.tiers.map((t) => (t.id === lower.id ? { ...t, tunnel } : t)) }, null)
    },

    setGrassPattern: (pattern) => {
      const { spec } = get()
      if ((spec.pitch?.pattern ?? 'plain') === pattern) return
      // Plain is the default: drop the block (keeps the stadium and its link small).
      const { pitch: _old, ...rest } = spec
      commit(pattern === 'plain' ? rest : { ...rest, pitch: { pattern } }, null)
    },

    setBoardsKind: (kind) => {
      const { spec } = get()
      if ((spec.boards?.kind ?? null) === kind) return
      const { boards: old, ...rest } = spec
      if (kind === null) return commit(rest, null)
      commit({ ...rest, boards: { ...(old ?? DEFAULT_BOARDS), kind } }, null)
    },

    setBoardText: (index, text) => {
      const { spec } = get()
      const value = text.trim().slice(0, MAX_BOARD_TEXT_LENGTH)
      if (!spec.boards || value === '' || spec.boards.texts[index] === undefined || spec.boards.texts[index] === value) return
      const texts = spec.boards.texts.map((t, i) => (i === index ? value : t))
      commit({ ...spec, boards: { ...spec.boards, texts } }, null)
    },

    addBoardText: () => {
      const { spec } = get()
      if (!spec.boards || spec.boards.texts.length >= MAX_BOARD_TEXTS) return
      const texts = [...spec.boards.texts, `Patrocinador ${spec.boards.texts.length + 1}`]
      commit({ ...spec, boards: { ...spec.boards, texts } }, null)
    },

    removeBoardText: (index) => {
      const { spec } = get()
      if (!spec.boards || spec.boards.texts.length <= 1 || spec.boards.texts[index] === undefined) return
      const texts = spec.boards.texts.filter((_, i) => i !== index)
      commit({ ...spec, boards: { ...spec.boards, texts } }, null)
    },

    setBoardColor: (which, color) => {
      const { spec } = get()
      if (!spec.boards || spec.boards[which] === color) return
      commit({ ...spec, boards: { ...spec.boards, [which]: color } }, `boards:${which}`)
    },

    setTierStrips: (on) => {
      const { spec } = get()
      if (!spec.boards || (spec.boards.tierStrips ?? false) === on) return
      const { tierStrips: _old, ...rest } = spec.boards
      commit({ ...spec, boards: on ? { ...rest, tierStrips: true } : rest }, null)
    },

    setGoalNetStyle: (netStyle) => {
      const { spec } = get()
      const goals = spec.goals ?? DEFAULT_GOALS
      if (goals.netStyle === netStyle) return
      commit(withGoals(spec, { ...goals, netStyle }), null)
    },

    setGoalNetColor: (netColor) => {
      const { spec } = get()
      const goals = spec.goals ?? DEFAULT_GOALS
      if (goals.netColor === netColor) return
      commit(withGoals(spec, { ...goals, netColor }), 'goals:color')
    },

    setRoofColor: (color) => {
      const { spec } = get()
      // Same key: moving around in the color picker counts as one undo step.
      commit({ ...spec, roof: { ...spec.roof, color } }, 'roof:color')
    },

    setStadiumName: (name) => {
      const { spec } = get()
      const stadiumName = name.slice(0, MAX_NAME_LENGTH)
      if (spec.meta.stadiumName === stadiumName) return
      commit({ ...spec, meta: { ...spec.meta, stadiumName } }, null)
    },

    setClubName: (name) => {
      const { spec } = get()
      const clubName = name.slice(0, MAX_NAME_LENGTH)
      if (spec.meta.clubName === clubName) return
      commit({ ...spec, meta: { ...spec.meta, clubName } }, null)
    },

    setClubColor: (which, color) => {
      const { spec } = get()
      // Same key: moving around in the color picker counts as one undo step.
      commit({ ...spec, meta: { ...spec.meta, colors: { ...spec.meta.colors, [which]: color } } }, `color:${which}`)
    },

    setSectionSeatColor: (tierId, sectionId, color) => {
      const { spec } = get()
      if (color === null) {
        // Remove the field: the section goes back to the default seat color.
        commit(
          mapSection(spec, tierId, sectionId, ({ seatColor: _removed, ...section }) => section),
          null,
        )
      } else {
        commit(mapSection(spec, tierId, sectionId, (section) => ({ ...section, seatColor: color })), `seatColor:${sectionId}`)
      }
    },

    setSectionSeating: (tierId, sectionId, seating) => {
      const { spec } = get()
      const section = spec.tiers.find((tier) => tier.id === tierId)?.sections.find((s) => s.id === sectionId)
      if (!section || (section.seating ?? 'popular') === seating) return
      // Popular is the default: drop the field (keeps the stadium and its link small).
      commit(
        mapSection(spec, tierId, sectionId, ({ seating: _old, ...rest }) => (seating === 'popular' ? rest : { ...rest, seating })),
        null,
      )
    },

    setSectionSeatModel: (tierId, sectionId, model) => {
      const { spec } = get()
      const section = spec.tiers.find((tier) => tier.id === tierId)?.sections.find((s) => s.id === sectionId)
      if (!section || (section.seatModel ?? null) === model) return
      commit(
        mapSection(spec, tierId, sectionId, ({ seatModel: _old, ...rest }) => (model === null ? rest : { ...rest, seatModel: model })),
        null,
      )
    },

    setSectionOverrideOn: (tierId, sectionId, on) => {
      const { spec } = get()
      const tier = spec.tiers.find((t) => t.id === tierId)
      const section = tier?.sections.find((s) => s.id === sectionId)
      if (!tier || !section || section.placement.kind !== 'side' || (section.override !== undefined) === on) return
      // Phase 42: the rows of the remodeled lower ring go all the way round (no side of its own).
      if (on && tier.level === 0 && spec.layout.frontRing) return
      commit(
        mapSection(spec, tierId, sectionId, ({ override: _old, ...rest }) => (on ? { ...rest, override: overrideFromTier(tier) } : rest)),
        null,
      )
    },

    setSectionBoxWall: (tierId, sectionId, wall) => {
      const { spec } = get()
      const tier = spec.tiers.find((t) => t.id === tierId)
      const section = tier?.sections.find((s) => s.id === sectionId)
      if (!tier || !section || section.placement.kind !== 'side') return
      if (JSON.stringify(section.boxWall ?? null) === JSON.stringify(wall)) return
      const withWall = mapSection(spec, tierId, sectionId, ({ boxWall: _old, ...rest }) => (wall ? { ...rest, boxWall: wall } : rest))
      // Only changing the floors or the style of a wall: nothing else moves.
      if (section.boxWall && wall) {
        commit(withWall, `boxWall:${sectionId}`)
        return
      }
      // On or off: the same side of every tier above goes off (on) or back on (off).
      const side = section.placement.side
      commit(
        {
          ...withWall,
          tiers: withWall.tiers.map((other) =>
            other.level <= tier.level
              ? other
              : {
                  ...other,
                  sections: other.sections.map((s) =>
                    s.placement.kind === 'side' && s.placement.side === side ? { ...s, enabled: wall === null } : s,
                  ),
                },
          ),
        },
        null,
      )
    },

    setSectionOverride: (tierId, sectionId, changes) => {
      const { spec } = get()
      const section = spec.tiers.find((t) => t.id === tierId)?.sections.find((s) => s.id === sectionId)
      if (!section?.override) return
      const next = { ...section.override, ...changes }
      if ((Object.keys(changes) as (keyof SectionOverride)[]).every((field) => section.override?.[field] === next[field])) return
      const key = `override:${sectionId}:${Object.keys(changes).sort().join(',')}`
      commit(mapSection(spec, tierId, sectionId, (s) => ({ ...s, override: next })), key)
    },

    setSectionTribune: (tierId, sectionId, width) => {
      const { spec } = get()
      const section = spec.tiers.find((tier) => tier.id === tierId)?.sections.find((s) => s.id === sectionId)
      // Only straight sides can have a tribune.
      if (!section || section.placement.kind !== 'side') return
      if ((section.tribune?.width ?? null) === width) return
      if (width === null) {
        commit(mapSection(spec, tierId, sectionId, ({ tribune: _old, ...rest }) => rest), null)
      } else {
        // Adding the tribune is its own undo step; then the same key makes dragging the width one step.
        const key = section.tribune ? `tribune:${sectionId}` : null
        // Keep the tribune color when only the width changes.
        commit(mapSection(spec, tierId, sectionId, (s) => ({ ...s, tribune: { ...s.tribune, width } })), key)
      }
    },

    setTierSeatColor: (tierId, color) => {
      const { spec } = get()
      const tier = spec.tiers.find((t) => t.id === tierId)
      if (!tier || (tier.seatColor ?? null) === color) return
      const tiers = spec.tiers.map((t) => {
        if (t.id !== tierId) return t
        const { seatColor: _old, ...rest } = t
        return color === null ? rest : { ...rest, seatColor: color }
      })
      commit({ ...spec, tiers }, color === null ? null : `tierSeatColor:${tierId}`)
    },

    setTierSeatPattern: (tierId, pattern) => {
      const { spec } = get()
      const tier = spec.tiers.find((t) => t.id === tierId)
      if (!tier) return
      if (!tier.seatPattern && pattern === null) return
      const tiers = spec.tiers.map((t) => {
        if (t.id !== tierId) return t
        const { seatPattern: _old, ...rest } = t
        return pattern === null ? rest : { ...rest, seatPattern: pattern }
      })
      const sameKind = pattern !== null && tier.seatPattern?.kind === pattern.kind
      commit({ ...spec, tiers }, sameKind ? `tierSeatPattern:${tierId}` : null)
    },

    setTribuneColor: (tierId, sectionId, color) => {
      const { spec } = get()
      const section = spec.tiers.find((tier) => tier.id === tierId)?.sections.find((s) => s.id === sectionId)
      if (!section?.tribune || (section.tribune.color ?? null) === color) return
      commit(
        mapSection(spec, tierId, sectionId, (s) => {
          if (!s.tribune) return s
          const { color: _old, ...tribune } = s.tribune
          return { ...s, tribune: color === null ? tribune : { ...tribune, color } }
        }),
        color === null ? null : `tribuneColor:${sectionId}`,
      )
    },

    setTierBoxes: (tierId, boxes) => {
      const { spec } = get()
      const tier = spec.tiers.find((t) => t.id === tierId)
      if (!tier || tier.level === 0) return
      if (JSON.stringify(tier.boxes ?? null) === JSON.stringify(boxes)) return
      const tiers = spec.tiers.map((t) => {
        if (t.id !== tierId) return t
        const { boxes: _old, ...rest } = t
        return boxes === null ? rest : { ...rest, boxes, baseHeight: Math.max(rest.baseHeight, BOX_MIN_GAP) }
      })
      commit({ ...spec, tiers }, null)
    },

    setBroadcastTier: (tierId) => {
      const { spec } = get()
      const current = spec.tiers.find((t) => t.broadcast)
      if ((current?.id ?? null) === tierId) return
      const booths = current?.broadcast?.booths ?? BOOTH_COUNT.default
      const tiers = spec.tiers.map((t) => {
        const { broadcast: _old, ...rest } = t
        return t.id === tierId ? { ...rest, broadcast: { booths } } : rest
      })
      commit({ ...spec, tiers }, null)
    },

    setBroadcastBooths: (booths) => {
      const { spec } = get()
      const current = spec.tiers.find((t) => t.broadcast)
      if (!current || current.broadcast?.booths === booths) return
      const tiers = spec.tiers.map((t) => (t.id === current.id ? { ...t, broadcast: { booths } } : t))
      commit({ ...spec, tiers }, 'broadcast:booths')
    },

    undo: () => {
      const { spec, history } = get()
      const result = undo(history, spec)
      if (result) set({ spec: result.value, history: result.history, benchesNotice: null })
    },

    redo: () => {
      const { spec, history } = get()
      const result = redo(history, spec)
      if (result) set({ spec: result.value, history: result.history, benchesNotice: null })
    },
  }
})

/**
 * The halo needs a full roof everywhere (spec validation). When a change leaves the roof not
 * full, the halo goes away in that same change (undo brings both back).
 */
function withoutBrokenHalo(spec: StadiumSpec): StadiumSpec {
  if (!spec.screens?.positions.includes('halo') || isFullRoof(spec.roof)) return spec
  const positions = spec.screens.positions.filter((p) => p !== 'halo')
  const { screens, ...rest } = spec
  return positions.length === 0 ? rest : { ...rest, screens: { ...screens, positions } }
}

/**
 * Floodlight towers and light bars only stand where they are allowed (floodlightTowersBlocker,
 * lightBarsBlocker). When a change breaks that rule (closing the corners, a roof on the oval,
 * another shape), they go away in that same change
 * (undo brings them back).
 */
function withoutBrokenFloodlights(spec: StadiumSpec): StadiumSpec {
  const kind = spec.lighting?.floodlights
  const broken = (kind === 'towers' && floodlightTowersBlocker(spec) !== null) || (kind === 'bars' && lightBarsBlocker(spec) !== null)
  if (!spec.lighting || !broken) return spec
  const { floodlights: _old, ...others } = spec.lighting
  return withLighting(spec, others)
}

/** The stadium with this lighting block; an empty one (no floodlights, no facade) is dropped. */
function withLighting(spec: StadiumSpec, lighting: NonNullable<StadiumSpec['lighting']>): StadiumSpec {
  const { lighting: _old, ...rest } = spec
  return lighting.floodlights === undefined && lighting.facade === undefined && lighting.streetLights === undefined ? rest : { ...rest, lighting }
}
