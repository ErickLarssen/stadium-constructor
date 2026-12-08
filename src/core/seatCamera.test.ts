import { describe, expect, it } from 'vitest'
import { rowRainAngles, rainCover, sectionRainSpan } from './rainCover'
import { seatEye, seatPivot, seatReport, seatWorldPosition, SEAT_PIVOT_DISTANCE } from './seatCamera'
import { seatPosition, sectionSeatGroups } from './seatLayout'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, type SectionPlacement, type StadiumSpec } from './spec'
import { sectionTransform } from './standGeometry'
import { resolveTiers, rowRise, SEATED_EYE_HEIGHT } from './tierLayout'
import { farCornerDistance, rowCValues } from './viewQuality'

const SIDES: SectionPlacement[] = ['north', 'south', 'east', 'west'].map((side) => ({ kind: 'side', side }) as SectionPlacement)

/** The world position and row of seat `index` of a section of the default stadium. */
function seatOf(spec: StadiumSpec, placement: SectionPlacement, index: number) {
  const [tier] = resolveTiers(spec.tiers)
  const [group] = sectionSeatGroups(placement, tier, spec.field, resolvePlanLayout(spec))
  const position = seatWorldPosition(seatPosition(group.matrices, index), sectionTransform(placement, spec.field))
  return { tier, position, row: group.tags.row[index] }
}

describe('seat camera', () => {
  it.each(SIDES)('the eye is 1.2 m above the step of the seat, behind the field line (%o)', (placement) => {
    const spec = createDefaultSpec()
    const { tier, position, row } = seatOf(spec, placement, 0)
    const eye = seatEye(position)
    expect(eye[1]).toBeCloseTo(tier.baseHeight + rowRise(tier, row) + SEATED_EYE_HEIGHT, 6)
    // Outside the field: beyond the touchline or the goal line.
    expect(Math.abs(eye[0]) > spec.field.length / 2 || Math.abs(eye[2]) > spec.field.width / 2).toBe(true)
  })

  it('the camera turns around a point just in front of the eye, toward the center of the field', () => {
    const eye: [number, number, number] = [0, 10, 50]
    const pivot = seatPivot(eye)
    expect(Math.hypot(pivot[0] - eye[0], pivot[1] - eye[1], pivot[2] - eye[2])).toBeCloseTo(SEAT_PIVOT_DISTANCE, 9)
    expect(pivot[2]).toBeLessThan(eye[2])
    expect(pivot[1]).toBeLessThan(eye[1])
  })

  it('the report has the same numbers as the two maps', () => {
    const base = createDefaultSpec()
    const spec = { ...base, roof: { ...base.roof, coverage: 'full' as const } }
    const placement = SIDES[3]
    const { tier, position, row } = seatOf(spec, placement, 40)
    const report = seatReport(spec, { sectionId: 's', model: 'simple', index: 0, tierId: tier.id, placement, row, position })
    expect(report).not.toBeNull()
    expect(report?.cValue).toBe(rowCValues(tier)[row])
    expect(report?.distance).toBeCloseTo(farCornerDistance(position, spec.field), 9)
    expect(report?.rainAngle).toBeCloseTo(rowRainAngles(tier, sectionRainSpan(rainCover(spec), placement))[row], 9)
  })

  it('a seat of a tier that no longer exists has no report', () => {
    const spec = createDefaultSpec()
    expect(seatReport(spec, { sectionId: 's', model: 'simple', index: 0, tierId: 'gone', placement: SIDES[0], row: 0, position: [0, 0, 0] })).toBeNull()
  })
})
