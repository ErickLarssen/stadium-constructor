// One section (straight side or corner) of one tier: the concrete steps, the front
// wall (club secondary color), the back wall (club primary color) and the seats.
// It only draws: the shapes and seat positions come from src/core.
// Geometry is recomputed only when this tier or the field changes (useMemo),
// and old geometry is freed with dispose().

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { usePhotoStore } from '../store/usePhotoStore'
import Crowd from './Crowd'
import { BoxGeometry, type BufferGeometry, InstancedBufferAttribute, type InstancedMesh } from 'three'
import { QUALITY } from '../core/quality'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { MATRIX_SIZE, type SeatTags, sectionSeatGroups, sectionStandingRails } from '../core/seatLayout'
import { type SeatPaint, seatColors } from '../core/seatPattern'
import { CREST_DARK, crestColors } from '../core/crest'
import { type MosaicFrame, type MosaicPicture, mosaicAisles, mosaicFrame, opaqueSpan, paintCrestMosaic, snapToAisles } from '../core/crestMosaic'
import { sectionAisleStairs } from '../core/aisleStairs'
import { drawCrestOnCanvas } from './crestCanvas'
import { buildSeatModel, SEAT_MODELS } from '../core/seatModels'
import { type PlanLayout, sectionPlan } from '../core/sectionPlan'
import type { SectionSeating } from '../core/seating'
import type { RailingStyle, SeatModel, SeatPattern, SectionPlacement, StadiumSpec } from '../core/spec'
import { groundLimit } from '../core/siteCut'
import { buildSectionStandParts, type PlacementTransform, sectionTransform, type StandCut } from '../core/standGeometry'
import { rowCValues, viewQualityColors } from '../core/viewQuality'
import { rainColors, rainCover, rowRainAngles, seatRainAngles, seatRainColors, sectionRainSpan } from '../core/rainCover'
import type { RoofSpan } from '../core/roofGeometry'
import type { RoofWarp } from '../core/roofShape'
import { seatWorldPosition } from '../core/seatCamera'
import { seatPosition } from '../core/seatLayout'
import { useSeatViewStore } from '../store/useSeatViewStore'
import type { ThreeEvent } from '@react-three/fiber'
import { type ResolvedTier, SEATED_EYE_HEIGHT } from '../core/tierLayout'
import { cOverFrontRing, type FrontRing as FrontRingData } from '../core/frontRing'
import { isBroadcastSide } from '../core/broadcastGeometry'
import BroadcastBooths from './BroadcastBooths'
import Tunnel from './Tunnel'
import { isTunnelSection, tunnelCut } from '../core/tunnelGeometry'
import AisleStairs from './AisleStairs'
import Vomitories from './Vomitories'
import { sectionVomitoryCut } from '../core/vomitoryGeometry'
import Boxes from './Boxes'
import Railing from './Railing'
import StandingRails from './StandingRails'
import { useSeatTextMosaic } from './useSeatTextMosaic'
import { toBufferGeometry } from './toBufferGeometry'
import { useStandBenchCut } from './useStandBenchCut'
import SurfaceMaterial from './SurfaceMaterial'

/**
 * The seat models (core/seatModels.ts), made once and shared by every seat of every stand.
 * They are never disposed: they live as long as the page.
 */
const SEAT_GEOMETRIES = Object.fromEntries(
  SEAT_MODELS.map((model) => [model, toBufferGeometry(buildSeatModel(model))]),
) as Record<SeatModel, BufferGeometry>

/** A seat as a plain box (low graphics quality): 12 triangles. */
const SIMPLE_SEAT = new BoxGeometry(0.42, 0.45, 0.4).translate(0, 0.225, 0)

interface SeatInstancesProps {
  model: SeatModel
  matrices: Float32Array
  tags: SeatTags
  paint: SeatPaint
  /** The club crest (phase 19) or the seat text (phase 27) made of seats, when this section has it. */
  mosaic?: Mosaic
  /** Seat map (phase 24): when set, each seat shows the map (view or rain) instead of its color. */
  seatMap?: SeatMapPaint | null
  /** "Câmera sentada" (phase 24): set only while waiting for a click on a seat. */
  onPick?: (index: number) => void
}

/**
 * What a seat map needs to color the seats of a section:
 * view = core/viewQuality.ts (C value of each row + distance of each seat);
 * rain = core/rainCover.ts (angle to the roof edge of each row).
 */
type SeatMapPaint =
  | {
      kind: 'view'
      rowC: number[]
      transform: PlacementTransform
      field: StadiumSpec['field']
      /** Phase 35: C value of a seat over the new lower ring in front (world point of the seat, on its step). */
      seatC?: (point: readonly [number, number, number], row: number) => number
    }
  | { kind: 'rain'; rowAngles: number[]; allCovered: boolean }
  | { kind: 'rain-seats'; tier: ResolvedTier; span: RoofSpan; warp: RoofWarp; transform: PlacementTransform }

interface Mosaic {
  frame: MosaicFrame
  picture: MosaicPicture
}

const MOSAIC_PICTURE = 256
/** Width of the dark outline of the seat mosaic, as a share of the picture (about one seat). */
const MOSAIC_OUTLINE = 0.06

/** The crest mosaic of this section, if the crest is set to be here (side and tier level). */
function useMosaic(tier: ResolvedTier, placement: SectionPlacement, field: StadiumSpec['field'], layout: PlanLayout, seating: SectionSeating): Mosaic | undefined {
  const crest = useStadiumStore((state) => state.spec.crest)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const ownImage = useCrestImageStore((state) => state.image)
  const here = crest?.seats !== undefined && placement.kind === 'side' && placement.side === crest.seats.side && tier.level === crest.seats.tier
  const bench = useStandBenchCut(tier, placement)
  const seatingType = seating.seating
  const tribuneWidth = seating.tribune?.width
  const picture = useMemo(() => {
    if (!crest || !here) return undefined
    const canvas = document.createElement('canvas')
    canvas.width = MOSAIC_PICTURE
    canvas.height = MOSAIC_PICTURE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    // Seats are big pixels: a thick dark outline keeps the crest apart from seats of its own color.
    const outline = MOSAIC_PICTURE * MOSAIC_OUTLINE
    const size = MOSAIC_PICTURE - outline
    drawCrestOnCanvas(ctx, crest, crestColors(crest, clubColors), outline / 2, outline / 2, size, { width: outline, color: CREST_DARK }, ownImage)
    const pixels = ctx.getImageData(0, 0, MOSAIC_PICTURE, MOSAIC_PICTURE)
    return { width: pixels.width, height: pixels.height, data: pixels.data }
  }, [crest, here, clubColors, ownImage])
  // The edges of the drawing on the aisle stairs of those rows (the same stairs that are drawn).
  const frame = useMemo(() => {
    const plain = picture ? mosaicFrame(tier) : null
    if (!plain || !picture) return null
    const stairs = sectionAisleStairs(placement, tier, field, layout, {
      seating: seatingType,
      tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
      bench,
    })
    return snapToAisles(plain, mosaicAisles(tier, plain, stairs.nosings), opaqueSpan(picture))
  }, [picture, tier, placement, field, layout, seatingType, tribuneWidth, bench])
  return useMemo(() => (frame && picture ? { frame, picture } : undefined), [frame, picture])
}

/**
 * The seats of one model: one InstancedMesh (one draw call for all of them).
 * Each seat has its own color ("instanceColor"), so patterns cost nothing extra to draw.
 * Changing a color only recomputes the colors, never the positions.
 */
/** Pointer-down handler that does nothing (see onClick below). */
const IGNORE_POINTER = () => {}

export function SeatInstances({ model, matrices, tags, paint, mosaic, seatMap, onPick }: SeatInstancesProps) {
  // Low graphics quality: every seat is a plain box (far fewer triangles).
  const simple = useViewStore((state) => QUALITY[state.quality].simpleSeats)
  const seatCount = matrices.length / MATRIX_SIZE
  const ref = useRef<InstancedMesh>(null)
  const colors = useMemo(() => {
    // A seat map replaces the club colors (and the crest mosaic) while it is on.
    if (seatMap?.kind === 'view') return viewQualityColors(matrices, tags, seatMap.rowC, seatMap.transform, seatMap.field, seatMap.seatC)
    if (seatMap?.kind === 'rain') return rainColors(tags, seatMap.rowAngles, seatMap.allCovered)
    if (seatMap?.kind === 'rain-seats') return seatRainColors(seatRainAngles(matrices, tags, seatMap.tier, seatMap.span, seatMap.warp, seatMap.transform))
    const result = seatColors(tags, paint)
    if (mosaic) paintCrestMosaic(result, matrices, tags, mosaic.frame, mosaic.picture)
    return result
  }, [tags, paint, matrices, mosaic, seatMap])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    // Lets three.js skip these seats when they are off-screen.
    mesh.computeBoundingSphere()
  }, [matrices, simple])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    if (!mesh.instanceColor || mesh.instanceColor.count !== seatCount) {
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(seatCount * 3), 3)
    }
    mesh.instanceColor.array.set(colors)
    mesh.instanceColor.needsUpdate = true
  }, [colors, seatCount, simple])
  return (
    // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
    // The material is white: each seat's own color (instanceColor) is the color drawn.
    // receiveOnly: in photo mode, seats get the shadows but cast none (scene/PhotoShadows.tsx).
    <instancedMesh
      key={`${seatCount}${simple}`}
      ref={ref}
      args={[simple ? SIMPLE_SEAT : SEAT_GEOMETRIES[model], undefined, seatCount]}
      userData={{ receiveOnly: true }}
      // Only while picking a seat: otherwise there are no handlers, so no raycasting cost.
      // The click needs a pointer-down handler too (react-three-fiber only remembers what was under
      // the pointer when it went down for objects that listen to it).
      onPointerDown={onPick ? IGNORE_POINTER : undefined}
      onClick={
        onPick
          ? (event: ThreeEvent<MouseEvent>) => {
              event.stopPropagation()
              if (event.instanceId !== undefined) onPick(event.instanceId)
            }
          : undefined
      }
    >
      <SurfaceMaterial surface="seatPlastic" color="#ffffff" />
    </instancedMesh>
  )
}

interface StandProps {
  /** A RESOLVED tier (absolute setback and baseHeight; see core/tierLayout.ts). With a boxBand, this section has boxes. */
  tier: ResolvedTier
  placement: SectionPlacement
  field: StadiumSpec['field']
  /** Stadium shape (and oval offsets): decides the plan of the section seen from above. */
  layout: PlanLayout
  /** Sector type, seat model and tribune of this section (decide the seat widths and models). */
  seating: SectionSeating
  /** Plain seat color of this section: its own, the tier's or the club's. */
  seatColor: string
  /** Whether the section has its own color (then the tier pattern is not used). */
  ownSeatColor: boolean
  /** The tier seat pattern, if any. */
  seatPattern?: SeatPattern
  /** Color of the tribuna de honra seats. */
  tribuneColor: string
  /** Section id: mixes the mosaic differently in each section. */
  sectionId: string
  /** Club primary color: the outside (back) wall. */
  primaryColor: string
  /** Club secondary color (boxes, crowd). */
  secondaryColor: string
  /** Phase 27, step 2: concrete of the steps, the front wall facing the field and the railing, if any. */
  concreteColor: string
  parapetColor: string
  railing?: RailingStyle
  /** Phase 35: the new lower ring in front of this (lower) tier: the view map checks the view over it. */
  frontRing?: FrontRingData
}

function Stand({
  tier,
  placement,
  field,
  layout,
  seating,
  seatColor,
  ownSeatColor,
  seatPattern,
  tribuneColor,
  sectionId,
  primaryColor,
  secondaryColor,
  concreteColor,
  parapetColor,
  railing,
  frontRing,
}: StandProps) {
  const transform = useMemo(() => sectionTransform(placement, field), [placement, field])
  // The crest mosaic or the seat text (phase 27, step 3): never both in one section (the spec checks it).
  const crestMosaic = useMosaic(tier, placement, field, layout, seating)
  const textMosaic = useSeatTextMosaic(tier, placement, layout, field)
  const mosaic = crestMosaic ?? textMosaic
  // The crowd only exists in photo mode (phase 22).
  const crowd = usePhotoStore((state) => (state.active ? state.crowd : 'empty'))
  // Seat maps (phase 24): view quality or rain; never in photo mode.
  const photo = usePhotoStore((state) => state.active)
  const seatMapChoice = useViewStore((state) => state.seatMap)
  const map = photo ? 'off' : seatMapChoice
  // The rain map needs the roof over this section (it depends on every tier and on the roof).
  // Read only while the rain map is on, so other edits do not re-render every stand.
  const rain = map === 'rain'
  const allTiers = useStadiumStore((state) => (rain ? state.spec.tiers : null))
  const roof = useStadiumStore((state) => (rain ? state.spec.roof : null))
  const layoutSpec = useStadiumStore((state) => (rain ? state.spec.layout : null))
  const seatMap = useMemo<SeatMapPaint | null>(() => {
    if (map === 'view') {
      const seatC = frontRing
        ? (point: readonly [number, number, number]) => cOverFrontRing(frontRing, field, point[0], point[2], point[1] + SEATED_EYE_HEIGHT)
        : undefined
      return { kind: 'view', rowC: rowCValues(tier), transform, field, seatC }
    }
    if (map === 'rain' && allTiers && roof && layoutSpec) {
      const cover = rainCover({ tiers: allTiers, roof, layout: layoutSpec, field })
      const span = sectionRainSpan(cover, placement)
      // Under a roof with points (phase 30) each seat has its own edge.
      if (cover.warp && span && !cover.allCovered) return { kind: 'rain-seats', tier, span, warp: cover.warp, transform }
      return { kind: 'rain', rowAngles: rowRainAngles(tier, span), allCovered: cover.allCovered }
    }
    return null
  }, [map, tier, transform, field, allTiers, roof, layoutSpec, placement, frontRing])

  // Steps and walls: number arrays from core -> three.js geometries.
  // Colors are not dependencies: changing a color only repaints, it does not rebuild.
  // Vomitories cut trenches into the steps (core/vomitoryGeometry.ts).
  const cutSeating = seating.seating
  const bench = useStandBenchCut(tier, placement)
  const cutTribune = seating.tribune?.width
  // Over a street (phase 32): past the lot line the rows hang (core/siteCut.ts).
  const site = useStadiumStore((state) => state.spec.site)
  const groundTo = useMemo(() => groundLimit(placement, layout, field, site), [placement, layout, field, site])
  const parts = useMemo(() => {
    const vomitories = tier.vomitories
      ? sectionVomitoryCut(placement, tier, field, layout, {
          seating: cutSeating,
          tribune: cutTribune === undefined ? undefined : { width: cutTribune },
          bench,
        })
      : undefined
    // The dressing-room tunnel is a trench cut into the front rows (core/tunnelGeometry.ts).
    const tunnel = tunnelCut(tier, placement, sectionPlan(placement, layout, field).path)
    const cuts = [vomitories, tunnel].filter((c): c is StandCut => c !== undefined)
    const data = buildSectionStandParts(placement, Number.isFinite(groundTo) ? { ...tier, groundTo } : tier, field, layout, cuts)
    return {
      steps: toBufferGeometry(data.steps),
      frontWall: toBufferGeometry(data.frontWall),
      backWall: toBufferGeometry(data.backWall),
    }
  }, [placement, tier, field, layout, cutSeating, cutTribune, bench, groundTo])
  // Free the old geometries from GPU memory when they are replaced or removed.
  useEffect(
    () => () => {
      parts.steps.dispose()
      parts.frontWall.dispose()
      parts.backWall.dispose()
    },
    [parts],
  )

  // Seats: one matrix per seat, all drawn in a single InstancedMesh.
  // Only the numbers of the seating are dependencies (the object is new on every spec change).
  const paint = useMemo<SeatPaint>(
    () => ({ base: seatColor, ownColor: ownSeatColor, pattern: seatPattern, tribune: tribuneColor, seed: sectionId }),
    [seatColor, ownSeatColor, seatPattern, tribuneColor, sectionId],
  )

  // One group (InstancedMesh) per seat model in this section.
  const seatingType = seating.seating
  const seatModel = seating.seatModel
  const tribuneWidth = seating.tribune?.width
  const seatGroups = useMemo(
    () =>
      sectionSeatGroups(placement, tier, field, layout, {
        seating: seatingType,
        seatModel,
        tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
        bench,
      }),
    [placement, tier, field, layout, seatingType, seatModel, tribuneWidth, bench],
  )
  // Phase 27, step 4: a standing sector has rails instead of seats.
  const standingRails = useMemo(
    () =>
      sectionStandingRails(placement, tier, field, layout, {
        seating: seatingType,
        tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
        bench,
      }),
    [placement, tier, field, layout, seatingType, tribuneWidth, bench],
  )

  // "Câmera sentada" (phase 24): clicking a seat sits there; the seat follows edits of this section.
  const picking = useSeatViewStore((state) => state.picking)
  const seatHere = useSeatViewStore((state) => (state.seat?.sectionId === sectionId ? state.seat : null))
  const tierId = tier.id
  const pickHandlers = useMemo(() => {
    if (!picking) return null
    return new Map(
      seatGroups.map((group) => [
        group.model,
        (index: number) =>
          useSeatViewStore.getState().sit({
            sectionId,
            tierId,
            model: group.model,
            index,
            placement,
            row: group.tags.row[index],
            position: seatWorldPosition(seatPosition(group.matrices, index), transform),
          }),
      ]),
    )
  }, [picking, seatGroups, sectionId, tierId, placement, transform])
  useEffect(() => {
    const seat = useSeatViewStore.getState().seat
    if (!seat || seat.sectionId !== sectionId) return
    const group = seatGroups.find((g) => g.model === seat.model)
    // The seat no longer exists (fewer rows, other seat model...): back to the general view.
    if (!group || seat.index >= group.tags.row.length) {
      useSeatViewStore.getState().standUp()
      return
    }
    const position = seatWorldPosition(seatPosition(group.matrices, seat.index), transform)
    const row = group.tags.row[seat.index]
    const moved = position.some((value, i) => Math.abs(value - seat.position[i]) > 1e-6)
    if (moved || row !== seat.row || tierId !== seat.tierId) useSeatViewStore.getState().sit({ ...seat, position, row, tierId })
  }, [seatGroups, transform, sectionId, tierId])
  // The section is turned off or removed while seated in it.
  useEffect(
    () => () => {
      if (useSeatViewStore.getState().seat?.sectionId === sectionId) useSeatViewStore.getState().standUp()
    },
    [sectionId],
  )
  // The fan on the chosen seat is hidden (the camera is in their head), in the section's local frame.
  const hiddenSeat = useMemo(() => {
    if (!seatHere) return undefined
    const group = seatGroups.find((g) => g.model === seatHere.model)
    return group && seatHere.index < group.tags.row.length ? seatPosition(group.matrices, seatHere.index) : undefined
  }, [seatHere, seatGroups])

  return (
    <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
      <mesh geometry={parts.steps}>
        <SurfaceMaterial surface="concrete" color={concreteColor} />
      </mesh>
      <mesh geometry={parts.frontWall}>
        <SurfaceMaterial surface="concrete" color={parapetColor} />
      </mesh>
      <StandingRails matrices={standingRails} />
      {railing && <Railing style={railing} tier={tier} placement={placement} field={field} layout={layout} parapetColor={parapetColor} />}
      <mesh geometry={parts.backWall}>
        <SurfaceMaterial surface="concrete" color={primaryColor} />
      </mesh>
      {tier.boxBand && (
        <Boxes placement={placement} band={tier.boxBand} field={field} layout={layout} parapetColor={secondaryColor} tier={tier} />
      )}
      {isTunnelSection(tier, placement) && (
        <Tunnel placement={placement} tier={tier} field={field} layout={layout} tubeColor={primaryColor} />
      )}
      {tier.broadcast && isBroadcastSide(placement) && (
        <BroadcastBooths placement={placement} tier={tier} field={field} layout={layout} />
      )}
      <AisleStairs placement={placement} tier={tier} field={field} layout={layout} seating={seating} />
      {tier.vomitories && <Vomitories placement={placement} tier={tier} field={field} layout={layout} seating={seating} />}
      {seatGroups.map((group) => (
        <SeatInstances
          key={group.model}
          model={group.model}
          matrices={group.matrices}
          tags={group.tags}
          paint={paint}
          mosaic={mosaic}
          seatMap={seatMap}
          onPick={pickHandlers?.get(group.model)}
        />
      ))}
      {crowd !== 'empty' && (
        <Crowd
          groups={seatGroups}
          level={crowd}
          seed={sectionId}
          primary={primaryColor}
          secondary={secondaryColor}
          hiddenSeat={hiddenSeat}
        />
      )}
    </group>
  )
}

// memo: a stand is only redrawn when its own props change.
export default memo(Stand)
