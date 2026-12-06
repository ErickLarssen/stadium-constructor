// Advertising boards around the field (phase 13). Pure functions: no React, no three.js.
//
// A ring of boards in the runoff area, facing the field: along both touchlines and behind
// both goal lines (behind the goal nets). Corners are left open (players and photographers
// walk there), and so is the way out of the dressing-room tunnel.
//
//   static = separate panels with a small gap between them; the ads stay put
//   led    = panels side by side, brighter; the ads change every LED_INTERVAL seconds
//
// Each panel shows one of the user's texts (fictitious sponsors), in turn: panel k shows
// text k mod n. World coordinates: field length along X, east side at +Z.

import { TUNNEL_WIDTH } from './tunnelGeometry'
import type { StadiumSpec } from './spec'

/** Size of one board (a usual stadium board is about 6 m x 0.9 m). */
export const BOARD_LENGTH = 6
export const BOARD_HEIGHT = 0.9
/** Static boards: gap between two panels. LED boards are side by side. */
export const STATIC_GAP = 0.3
/** How far the boards are from the touchlines and from the goal lines, at most. */
export const SIDE_OFFSET = 3
export const END_OFFSET = 4
/** They always stay this far inside the runoff (room for the stand's front wall). */
export const RUNOFF_MARGIN = 0.5
/** Opening left in front of the tunnel (tunnel + 1 m each side). */
export const TUNNEL_OPENING = TUNNEL_WIDTH + 2
/** LED boards change their ads every this many seconds. */
export const LED_INTERVAL = 6
/** Limits of the user's texts. */
export const MAX_BOARD_TEXTS = 6
export const MAX_BOARD_TEXT_LENGTH = 20
/** The texts a stadium gets when the boards are turned on (fictitious sponsors). */
export const DEFAULT_BOARD_TEXTS = ['Sua marca aqui', 'Banco Aurora', 'Refrigerante Brisa', 'Pneus Trovão']

export type BoardKind = 'static' | 'led'

/** What the boards get when they are turned on: white text on the dark blue of many sponsors. */
export const DEFAULT_BOARDS = { texts: DEFAULT_BOARD_TEXTS, background: '#0d2a5c', textColor: '#ffffff' }

/** One board: its center on the ground, which way it faces, its length, and which text it shows. */
export interface BoardSlot {
  x: number
  z: number
  /** Turn around Y so that the board's face (+Z) looks at the field. */
  rotationY: number
  length: number
  /** Index of the text it shows (k mod number of texts). */
  text: number
}

/** Where the tunnel comes out, if there is one (its opening is left free). */
export type TunnelPosition = 'side' | 'end' | null

/**
 * Every board around the field. `texts` = how many texts the user has (at least 1).
 * `westOpenings`: more stretches of the west touchline (x from, to) left free, e.g. the
 * technical areas of the substitutes' benches (phase 18).
 */
export function boardSlots(
  field: StadiumSpec['field'],
  kind: BoardKind,
  texts: number,
  tunnel: TunnelPosition = null,
  westOpenings: readonly (readonly [number, number])[] = [],
): BoardSlot[] {
  const halfLength = field.length / 2
  const halfWidth = field.width / 2
  const room = Math.max(1, field.runoff - RUNOFF_MARGIN)
  const side = Math.min(SIDE_OFFSET, room)
  const end = Math.min(END_OFFSET, room)
  const gap = kind === 'static' ? STATIC_GAP : 0
  const slots: BoardSlot[] = []

  /** Panels along one straight run, centered on it. `place(s)` turns a position along the run into (x, z). */
  const run = (from: number, to: number, rotationY: number, place: (s: number) => [number, number]) => {
    const length = to - from
    const count = Math.floor((length + gap) / (BOARD_LENGTH + gap) + 1e-9)
    if (count <= 0) return
    const used = count * BOARD_LENGTH + (count - 1) * gap
    let s = from + (length - used) / 2 + BOARD_LENGTH / 2
    for (let k = 0; k < count; k++) {
      const [x, z] = place(s)
      slots.push({ x, z, rotationY, length: BOARD_LENGTH, text: slots.length % Math.max(1, texts) })
      s += BOARD_LENGTH + gap
    }
  }
  /** A straight run, split around its openings (the tunnel, the technical areas). */
  const line = (from: number, to: number, rotationY: number, place: (s: number) => [number, number], openings: readonly (readonly [number, number])[]) => {
    const sorted = [...openings].sort((a, b) => a[0] - b[0])
    let start = from
    for (const [a, b] of sorted) {
      if (b <= start) continue
      if (a > start) run(start, Math.min(a, to), rotationY, place)
      start = Math.max(start, b)
      if (start >= to) return
    }
    run(start, to, rotationY, place)
  }
  const tunnelOpening = [-TUNNEL_OPENING / 2, TUNNEL_OPENING / 2] as const

  // Touchlines: east (+Z) faces -Z, west (-Z, main side, where the tunnel can be) faces +Z.
  line(-halfLength, halfLength, Math.PI, (s) => [s, halfWidth + side], [])
  line(-halfLength, halfLength, 0, (s) => [s, -(halfWidth + side)], tunnel === 'side' ? [tunnelOpening, ...westOpenings] : westOpenings)
  // Goal lines: north (+X, where the tunnel can be) faces -X, south (-X) faces +X.
  line(-halfWidth, halfWidth, -Math.PI / 2, (s) => [halfLength + end, s], tunnel === 'end' ? [tunnelOpening] : [])
  line(-halfWidth, halfWidth, Math.PI / 2, (s) => [-(halfLength + end), s], [])
  return slots
}
