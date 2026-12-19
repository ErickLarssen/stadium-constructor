// The 3D scene: canvas, camera, orbit controls, lights and sky.
// Rules from CLAUDE.md: dpr limited to 1.5 and no shadows (performance), except the sun's shadow in
// photo mode (phase 22). The shadow map is enabled on the renderer, but no light casts a shadow
// outside photo mode, so it costs nothing there. The graphics quality (useViewStore,
// core/quality.ts) can lower the dpr further.

import { OrbitControls, Stats } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useMemo } from 'react'
import { boxSectionIds } from '../core/boxGeometry'
import { stadiumBoxWalls } from '../core/boxWall'
import BoxWall from './BoxWall'
import { BASE_MAX_DISTANCE, MIN_ZOOM_DISTANCE } from '../core/cameraFraming'
import { isSectionBuilt, resolvePlanLayout, shapeLayout } from '../core/sectionPlan'
import { ringArea, ringAreaCValues } from '../core/frontRing'
import { resolveTiers, tierAt, type ResolvedTier } from '../core/tierLayout'
import { QUALITY } from '../core/quality'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import FpsWatch from './FpsWatch'
import PhotoCapture from './PhotoCapture'
import PhotoShadows from './PhotoShadows'
import { usePhotoStore } from '../store/usePhotoStore'
import CameraFraming from './CameraFraming'
import CameraZoom from './CameraZoom'
import SeatCamera from './SeatCamera'
import { useSeatViewStore } from '../store/useSeatViewStore'
import AdBoards from './AdBoards'
import ExitRamps from './ExitRamps'
import Benches from './Benches'
import Decorations from './Decorations'
import CatalogFacade from './CatalogFacade'
import SiteBoundary from './SiteBoundary'
import Perimeter from './Perimeter'
import Entrances from './Entrances'
import StreetLights from './StreetLights'
import Vehicles from './Vehicles'
import StreetLevel from './StreetLevel'
import SunkenSite from './SunkenSite'
import Facade from './Facade'
import FeasibilityHighlight from './FeasibilityHighlight'
import CornerFlags from './CornerFlags'
import Field from './Field'
import City from './City'
import Landscape from './Landscape'
import SurroundingElements from './SurroundingElements'
import GoalEndCrests from './GoalEndCrests'
import StadiumSign from './StadiumSign'
import StructureTowers from './StructureTowers'
import Floodlights from './Floodlights'
import LedFacade from './LedFacade'
import Goals from './Goals'
import RetractableRoof from './RetractableRoof'
import SceneLighting from './SceneLighting'
import Screens from './Screens'
import Roof from './Roof'
import RoofCrest from './RoofCrest'
import Stand from './Stand'
import FreeCurveEditor from './FreeCurveEditor'
import RoofPointEditor from './RoofPointEditor'
import { DEFAULT_CONCRETE_COLOR } from '../core/constants'
import Track from './Track'
import PhotoEnvironment from './PhotoEnvironment'
import PhotoEffects from './PhotoEffects'

// Where the sun is. Used by both the sky and the directional light,
// so the light comes from where the sun appears.

/** Draws one Stand for every enabled side and corner of every tier in the spec. */
function Stands() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const finish = useStadiumStore((state) => state.spec.standFinish)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const shape = layoutSpec.shape
  // Upper tiers are stored relative to the tier below; resolve them to real positions.
  const resolved = useMemo(() => resolveTiers(tiers), [tiers])
  // Shape and, for an oval, where its ellipses go (depends on the lower tier and the field).
  // Only the numbers are dependencies: moving an upper tier slider does not rebuild every stand.
  // Free plan (phase 28): its curve too (the same object while the points stay the same: it is cached).
  // Phase 42: the remodeled lower ring too (its three distances).
  const { oval, ends, endOffset, exponent, free, ring } = resolvePlanLayout({ layout: layoutSpec, tiers, field })
  const [ringFront, ringSide, ringEnd, ringBack] = [ring?.front, ring?.side, ring?.end, ring?.back]
  const layout = useMemo(
    () => ({
      ...shapeLayout(shape, { x: oval.x, z: oval.z }, { north: ends.north, south: ends.south }, endOffset, exponent),
      ...(free ? { free } : {}),
      ...(ringFront !== undefined && ringSide !== undefined && ringEnd !== undefined && ringBack !== undefined
        ? { ring: { front: ringFront, side: ringSide, end: ringEnd, back: ringBack } }
        : {}),
    }),
    [shape, oval.x, oval.z, ends.north, ends.south, endOffset, exponent, free, ringFront, ringSide, ringEnd, ringBack],
  )

  // Boxes (camarotes): which sections get them. The others get their tier WITHOUT the box band,
  // so their concrete is not cut. Both versions are made once per tier change (stable for memo).
  const boxIds = useMemo(() => boxSectionIds(resolved, layout), [resolved, layout])
  // Phase 26: each section gets the tier as it is at its place (a side can have its own rows, rake, setback).
  // Made once per tier change, so the objects are stable for the Stand memos.
  const sectionTier = useMemo(() => {
    const byId = new Map<string, ResolvedTier>()
    for (const tier of resolved) {
      const plain = new Map<ResolvedTier, ResolvedTier>()
      for (const section of tier.sections) {
        const own = tierAt(tier, section.placement)
        if (boxIds.has(section.id) || !own.boxBand) {
          byId.set(section.id, own)
          continue
        }
        if (!plain.has(own)) plain.set(own, { ...own, boxBand: undefined })
        byId.set(section.id, plain.get(own)!)
      }
    }
    return byId
  }, [resolved, boxIds])

  // Phase 42: the C value of each area of the remodeled lower ring (for the view seat map).
  const ringC = useMemo(() => ringAreaCValues({ layout: layoutSpec, tiers, field }), [layoutSpec, tiers, field])

  // "Paredões de camarotes" (phase 26): floors of boxes behind straight sides with no tier above.
  const walls = useMemo(() => stadiumBoxWalls(resolved, layout, field), [resolved, layout, field])

  const stands = resolved.flatMap((tier) =>
    tier.sections.flatMap((section) => {
      // Off, or not part of this shape (a rectangular stadium has no corners).
      if (!isSectionBuilt(section, layout)) return []
      return [
        <Stand
          key={section.id}
          tier={sectionTier.get(section.id) ?? tier}
          placement={section.placement}
          field={field}
          layout={layout}
          seating={section}
          // A section's own seat color wins over the tier color, which wins over the club seat color.
          seatColor={section.seatColor ?? tier.seatColor ?? colors.seat}
          ownSeatColor={section.seatColor !== undefined}
          seatPattern={tier.seatPattern}
          // The tribuna de honra stands out: club secondary color unless it has its own.
          tribuneColor={section.tribune?.color ?? colors.secondary}
          sectionId={section.id}
          primaryColor={colors.primary}
          secondaryColor={colors.secondary}
          concreteColor={finish?.concrete ?? DEFAULT_CONCRETE_COLOR}
          parapetColor={finish?.parapet ?? colors.secondary}
          railing={finish?.railing}
          ringC={tier.level === 0 ? ringC?.[ringArea(section.placement)] : undefined}
        />,
      ]
    }),
  )
  return (
    <>
      {stands}
      {walls.map((placed) => (
        <BoxWall key={`wall-${placed.sectionId}`} placed={placed} field={field} parapetColor={colors.secondary} shellColor={colors.primary} />
      ))}
    </>
  )
}

export default function StadiumCanvas() {
  const quality = useViewStore((state) => state.quality)
  const photo = usePhotoStore((state) => state.active)
  // "Câmera sentada" (phase 24): from a seat, dragging turns the head (no zoom, no panning).
  const seated = useSeatViewStore((state) => state.seat !== null)
  const editingCurve = useViewStore((state) => state.editingCurve)
  return (
    <Canvas
      dpr={QUALITY[quality].dpr}
      shadows="percentage"
      camera={{ position: [90, 70, 110], fov: 50, near: 0.5, far: 20000 }}
    >
      {/* Sky, sun or moon and stars: day or night (SceneLighting). */}
      <SceneLighting />
      {/* What the realistic materials reflect (photo mode only, phase 38). */}
      <PhotoEnvironment />

      <Field />
      <StreetLevel>
        <Landscape />
        <SurroundingElements />
        <City />
        <SiteBoundary />
        <Perimeter />
        <Entrances />
        <StreetLights />
        <Vehicles />
      </StreetLevel>
      <SunkenSite />
      <GoalEndCrests />
      <CornerFlags />
      <RoofCrest />
      <Goals />
      <AdBoards />
      <Track />
      <Stands />
      <FeasibilityHighlight />
      <ExitRamps />
      <Roof />
      <RetractableRoof />
      <Screens />
      <Floodlights />
      <Benches />
      <Facade />
      <CatalogFacade />
      <StructureTowers />
      <Decorations />
      <StadiumSign />
      <LedFacade />
      <FpsWatch />
      <PhotoCapture />
      <PhotoShadows />
      <PhotoEffects />
      <FreeCurveEditor />
      <RoofPointEditor />

      <OrbitControls
        target={[0, 0, 0]}
        makeDefault
        enableDamping
        // Never let the camera go below the horizon (under the ground).
        // Seated, looking up and down is free (the camera stays at the eye).
        maxPolarAngle={seated ? Math.PI - 0.05 : Math.PI / 2 - 0.05}
        minPolarAngle={seated ? 0.05 : 0}
        minDistance={seated ? 0 : MIN_ZOOM_DISTANCE}
        enableZoom={!seated}
        enablePan={!seated}
        // Free plan editing (phase 28, step 2): the left button drags the curve points, not the camera.
        enableRotate={!editingCurve}
        // Seated, the camera turns around a point just in front of the eye: a negative speed makes
        // dragging feel like turning the head (the view follows the mouse).
        rotateSpeed={seated ? -0.4 : 1}
        // The mouse wheel (or a pinch) zooms toward the point under the cursor, not only toward
        // the center: any goal, sector or roof can be seen up close. "Centralizar" brings the
        // camera back to the center of the field.
        zoomToCursor
        // The farthest zoom grows for very big stadiums (set by CameraFraming).
        maxDistance={BASE_MAX_DISTANCE}
        // Panning (right button / two fingers) slides along the ground,
        // so the point we orbit around stays at ground level.
        screenSpacePanning={false}
      />

      <CameraFraming />
      <CameraZoom />
      <SeatCamera />

      {/* FPS counter, only while developing (npm run dev). */}
      {import.meta.env.DEV && !photo && <Stats />}
    </Canvas>
  )
}
