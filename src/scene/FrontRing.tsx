// The new lower ring in front of the oval (phase 35, step 3): its concrete (core/frontRingGeometry.ts)
// and its seats (one InstancedMesh per seat model, like every stand). It only draws: the rows come
// from core/frontRing.ts. Geometry is rebuilt only when the ring changes, and old geometry is freed.

import { memo, useEffect, useMemo } from 'react'
import { type FrontRing as FrontRingData, frontRingFloorOutline, frontRingRowGaps, type FrontRingSection, frontRingSeatPlan, frontRingSeating } from '../core/frontRing'
import { buildFrontRingParts } from '../core/frontRingGeometry'
import { planAisleStairs } from '../core/aisleStairs'
import { planSeatGroups } from '../core/seatLayout'
import type { SeatPaint } from '../core/seatPattern'
import type { SeatPattern, StadiumSpec, Tier } from '../core/spec'
import { sectionTransform } from '../core/standGeometry'
import { rowCValues } from '../core/viewQuality'
import { usePhotoStore } from '../store/usePhotoStore'
import { useViewStore } from '../store/useViewStore'
import Crowd from './Crowd'
import { SeatInstances } from './Stand'
import { StairInstances } from './AisleStairs'
import { toBufferGeometry } from './toBufferGeometry'
import { polygonPlane, rectPoints } from './polygonPlane'
import SurfaceMaterial from './SurfaceMaterial'

interface SectionProps {
  section: FrontRingSection
  tier: Tier
  field: StadiumSpec['field']
  seatColor: string
  ownSeatColor: boolean
  seatPattern?: SeatPattern
  primaryColor: string
  secondaryColor: string
  concreteColor: string
  parapetColor: string
}

function FrontRingSectionView({ section, tier, field, seatColor, ownSeatColor, seatPattern, primaryColor, secondaryColor, concreteColor, parapetColor }: SectionProps) {
  const transform = useMemo(() => sectionTransform(section.placement, field), [section.placement, field])
  const parts = useMemo(() => {
    const data = buildFrontRingParts(section, tier)
    return { steps: toBufferGeometry(data.steps), parapet: toBufferGeometry(data.parapet) }
  }, [section, tier])
  useEffect(
    () => () => {
      parts.steps.dispose()
      parts.parapet.dispose()
    },
    [parts],
  )
  const seating = useMemo(() => frontRingSeating(section), [section])
  // The same pieces the capacity counts (capacity.ts frontRingPlaces): the plan of the rows and the row gaps (the tunnel).
  const seatGroups = useMemo(
    () => planSeatGroups(tier, frontRingSeatPlan(section, tier), { ...seating, gaps: frontRingRowGaps(section, tier) }),
    [tier, section, seating],
  )
  // Step 4: stairs in the aisles, on the same rows, pieces and gaps as the seats.
  const stairs = useMemo(
    () => planAisleStairs(tier, frontRingSeatPlan(section, tier), { ...seating, gaps: frontRingRowGaps(section, tier) }),
    [tier, section, seating],
  )
  const paint = useMemo<SeatPaint>(
    () => ({ base: seatColor, ownColor: ownSeatColor, pattern: seatPattern, tribune: seatColor, seed: seating.id }),
    [seatColor, ownSeatColor, seatPattern, seating.id],
  )
  // Seat map (phase 24): only the view map applies to the new ring (it has no roof of its own).
  const photo = usePhotoStore((state) => state.active)
  const map = useViewStore((state) => state.seatMap)
  const seatMap = useMemo(
    () => (!photo && map === 'view' ? { kind: 'view' as const, rowC: rowCValues(tier), transform, field } : null),
    [photo, map, tier, transform, field],
  )
  const crowd = usePhotoStore((state) => (state.active ? state.crowd : 'empty'))
  return (
    <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
      <mesh geometry={parts.steps}>
        <SurfaceMaterial surface="concrete" color={concreteColor} />
      </mesh>
      <mesh geometry={parts.parapet}>
        <SurfaceMaterial surface="concrete" color={parapetColor} />
      </mesh>
      <StairInstances stairs={stairs} />
      {seatGroups.map((group) => (
        <SeatInstances key={group.model} model={group.model} matrices={group.matrices} tags={group.tags} paint={paint} seatMap={seatMap} />
      ))}
      {crowd !== 'empty' && <Crowd groups={seatGroups} level={crowd} seed={seating.id} primary={primaryColor} secondary={secondaryColor} />}
    </group>
  )
}

interface FrontRingProps {
  ring: FrontRingData
  field: StadiumSpec['field']
  /** The lower tier (its seat color and pattern go on in front). */
  lower: Pick<Tier, 'seatColor' | 'seatPattern'>
  clubSeatColor: string
  primaryColor: string
  secondaryColor: string
  concreteColor: string
  parapetColor: string
}

/** Height of the paved floor above the ground (just enough not to flicker with it). */
const FLOOR_LIFT = 0.02

/** The paved floor where the track was: from the runoff strip of the field to the front of the old oval. */
function TrackFloor({ ring, field, color }: { ring: FrontRingData; field: StadiumSpec['field']; color: string }) {
  const geometry = useMemo(() => {
    const hx = field.length / 2 + field.runoff
    const hz = field.width / 2 + field.runoff
    return polygonPlane(frontRingFloorOutline(ring), [rectPoints(-hx, hx, -hz, hz)])
  }, [ring, field])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_LIFT, 0]}>
      <meshLambertMaterial color={color} />
    </mesh>
  )
}

function FrontRing({ ring, field, lower, clubSeatColor, ...colors }: FrontRingProps) {
  return (
    <>
      <TrackFloor ring={ring} field={field} color={colors.concreteColor} />
      {ring.sections.map((section) => (
        <FrontRingSectionView
          key={section.section.id}
          section={section}
          tier={ring.tier}
          field={field}
          seatColor={section.section.seatColor ?? lower.seatColor ?? clubSeatColor}
          ownSeatColor={section.section.seatColor !== undefined}
          seatPattern={lower.seatPattern}
          {...colors}
        />
      ))}
    </>
  )
}

export default memo(FrontRing)
