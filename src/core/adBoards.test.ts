import { describe, expect, it } from 'vitest'
import { BOARD_LENGTH, boardSlots, DEFAULT_BOARDS, RUNOFF_MARGIN, STATIC_GAP, TUNNEL_OPENING } from './adBoards'
import { createDefaultSpec, stadiumSpecSchema } from './spec'

const field = createDefaultSpec().field

describe('ad board placement', () => {
  it('rings the field: both touchlines and both goal lines, in the runoff, none on the pitch', () => {
    const slots = boardSlots(field, 'static', 4)
    expect(slots.length).toBeGreaterThan(20)
    for (const slot of slots) {
      const insidePitch = Math.abs(slot.x) < field.length / 2 && Math.abs(slot.z) < field.width / 2
      expect(insidePitch).toBe(false)
      expect(Math.abs(slot.x)).toBeLessThanOrEqual(field.length / 2 + field.runoff - RUNOFF_MARGIN + 1e-9)
      expect(Math.abs(slot.z)).toBeLessThanOrEqual(field.width / 2 + field.runoff - RUNOFF_MARGIN + 1e-9)
    }
    // Every side has boards.
    expect(slots.some((s) => s.z > field.width / 2)).toBe(true)
    expect(slots.some((s) => s.z < -field.width / 2)).toBe(true)
    expect(slots.some((s) => s.x > field.length / 2)).toBe(true)
    expect(slots.some((s) => s.x < -field.length / 2)).toBe(true)
  })

  it('each board faces the field (its +Z turned by rotationY points toward the center)', () => {
    for (const slot of boardSlots(field, 'led', 3)) {
      const face = [Math.sin(slot.rotationY), Math.cos(slot.rotationY)] // +Z after the turn, in (x, z)
      expect(face[0] * -slot.x + face[1] * -slot.z).toBeGreaterThan(0)
    }
  })

  it('static boards have gaps, LED ones are side by side, never overlapping', () => {
    for (const kind of ['static', 'led'] as const) {
      const touchline = boardSlots(field, kind, 1).filter((s) => s.z > field.width / 2).sort((a, b) => a.x - b.x)
      for (let i = 1; i < touchline.length; i++) {
        const step = touchline[i].x - touchline[i - 1].x
        expect(step).toBeCloseTo(BOARD_LENGTH + (kind === 'static' ? STATIC_GAP : 0))
      }
    }
  })

  it('texts take turns: board k shows text k mod n', () => {
    const slots = boardSlots(field, 'static', 3)
    slots.forEach((slot, k) => expect(slot.text).toBe(k % 3))
  })

  it('leaves the tunnel way free (west side or north end)', () => {
    const side = boardSlots(field, 'static', 1, 'side').filter((s) => s.z < -field.width / 2)
    for (const s of side) expect(Math.abs(s.x) - BOARD_LENGTH / 2).toBeGreaterThanOrEqual(TUNNEL_OPENING / 2 - 1e-9)
    const end = boardSlots(field, 'static', 1, 'end').filter((s) => s.x > field.length / 2)
    for (const s of end) expect(Math.abs(s.z) - BOARD_LENGTH / 2).toBeGreaterThanOrEqual(TUNNEL_OPENING / 2 - 1e-9)
    expect(side.length).toBeLessThan(boardSlots(field, 'static', 1).filter((s) => s.z < -field.width / 2).length)
  })
})

describe('boards in the schema', () => {
  it('accepts 1 to 6 texts of up to 20 letters', () => {
    const spec = { ...createDefaultSpec(), boards: { kind: 'led' as const, ...DEFAULT_BOARDS } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, boards: { ...spec.boards, texts: [] } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...spec, boards: { ...spec.boards, texts: Array(7).fill('a') } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...spec, boards: { ...spec.boards, texts: ['x'.repeat(21)] } }).success).toBe(false)
  })
})
