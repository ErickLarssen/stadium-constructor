// Phase 28 is done when an oval, a near rectangle and a free shape can be made with no false block,
// and the capacity matches the seats drawn (ROADMAP).
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { checkFeasibility, freePlanDepth } from './feasibility'
import { defaultFreePoints, limitFreeMove } from './freePlan'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { FREE_PLAN_REACH, type SectionPlacement, type StadiumSpec } from './spec'
import { applyTransform, buildStepProfile, sectionTransform } from './standGeometry'
import { createFromTemplate } from './templates'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'

const ORDER: SectionPlacement[] = [
  { kind: 'side', side: 'north' },
  { kind: 'corner', corner: 'ne' },
  { kind: 'side', side: 'east' },
  { kind: 'corner', corner: 'se' },
  { kind: 'side', side: 'south' },
  { kind: 'corner', corner: 'sw' },
  { kind: 'side', side: 'west' },
  { kind: 'corner', corner: 'nw' },
]

/** 12 points at equal angles on a superellipse |x/A|^n + |z/B|^n = 1. */
function superellipsePoints(A: number, B: number, n: number): [number, number][] {
  return Array.from({ length: 12 }, (_, i) => {
    const t = (2 * Math.PI * i) / 12
    const c = Math.cos(t)
    const s = Math.sin(t)
    return [A * Math.sign(c) * Math.abs(c) ** (2 / n), B * Math.sign(s) * Math.abs(s) ** (2 / n)] as [number, number]
  })
}

function free(points: [number, number][], mirror?: 'both'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  return { ...spec, layout: { ...spec.layout, shape: 'free', free: { points, ...(mirror ? { mirror } : {}) } } }
}

/** A crooked shape made by dragging (with the drag limit, as the editor does), no symmetry. */
function crookedByDrag(): StadiumSpec {
  const base = createLargeStadiumSpec()
  const depth = freePlanDepth(base)
  let points = defaultFreePoints(base.field)
  for (const [index, dx, dz] of [
    [2, 12, 10],
    [3, 0, 9],
    [9, 0, -4],
    [7, -6, -5],
  ] as const) {
    const to: [number, number] = [points[index][0] + dx, points[index][1] + dz]
    const { at } = limitFreeMove(points, index, points[index], to, undefined, base.field, depth, FREE_PLAN_REACH)
    points = points.map((p, i) => (i === index ? at : p))
  }
  return free(points)
}

const field = createLargeStadiumSpec().field
const SHAPES: [string, StadiumSpec][] = [
  // An ellipse round the field (the field corners well inside it).
  ['oval', free(superellipsePoints((field.length / 2) * 1.5, (field.width / 2) * 1.5, 2), 'both')],
  // A near rectangle: a squarer superellipse, a few meters round the field.
  ['near rectangle', free(superellipsePoints(field.length / 2 + 6, field.width / 2 + 6, 8), 'both')],
  ['crooked', crookedByDrag()],
  ['template "Estádio da Enseada"', createFromTemplate('cove')],
]

describe('phase 28 done: oval, near rectangle and a free shape', () => {
  it.each(SHAPES)('%s: no block', (_, spec) => {
    expect(checkFeasibility(spec).filter((r) => r.level === 'block')).toEqual([])
  })

  it.each(SHAPES)('%s: drawn seats = capacity', (_, spec) => {
    const layout = resolvePlanLayout(spec)
    let drawn = 0
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (isSectionBuilt(section, layout)) drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout, section).length / MATRIX_SIZE
      }
    }
    expect(drawn).toBe(computeCapacity(spec))
  })

  it.each(SHAPES)('%s: the sections meet with no gap and the rows are level', (_, spec) => {
    const layout = resolvePlanLayout(spec)
    const world = (placement: SectionPlacement, p: [number, number]) => applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])
    for (const tier of resolveTiers(spec.tiers)) {
      for (const d of [tier.setback, tier.setback + tier.rows * tier.rowDepth]) {
        ORDER.forEach((placement, i) => {
          const next = ORDER[(i + 1) % ORDER.length]
          const a = sectionPlan(placement, layout, spec.field).path(d)
          const b = sectionPlan(next, layout, spec.field).path(d)
          const [ax, , az] = world(placement, a[0])
          const [bx, , bz] = world(next, b[b.length - 1])
          expect(Math.hypot(ax - bx, az - bz)).toBeLessThan(0.01)
        })
      }
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const own = tierAt(tier, section.placement)
        const heights = buildStepProfile(own).map((step) => step.y)
        const matrices = sectionSeatMatrices(section.placement, own, spec.field, layout, section)
        for (let k = 0; k < matrices.length / MATRIX_SIZE; k++) {
          expect(Math.min(...heights.map((h) => Math.abs(h - matrices[k * MATRIX_SIZE + 13])))).toBeLessThan(1e-3)
        }
      }
    }
  })

  it.each(SHAPES)('%s: the share link gives the same stadium back', (_, spec) => {
    const back = specFromLinkData(specToLinkData(spec))
    expect(back.ok && back.spec.layout).toEqual(spec.layout)
    expect(back.ok && computeCapacity(back.spec)).toBe(computeCapacity(spec))
  })
})
