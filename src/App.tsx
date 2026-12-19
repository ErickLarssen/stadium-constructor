// Root component: the 3D scene on the left, the editor panel on the right.
import StadiumCanvas from './scene/StadiumCanvas'
import CameraButtons from './ui/CameraButtons'
import EditorPanel from './ui/EditorPanel'
import Notice from './ui/Notice'
import PhotoBar from './ui/PhotoBar'
import GeminiDialog from './ui/GeminiDialog'
import SeatMapLegend from './ui/SeatMapLegend'
import SeatViewBar from './ui/SeatViewBar'
import { useSeatWalkKeys } from './ui/useSeatWalkKeys'
import { useSeatViewStore } from './store/useSeatViewStore'
import CatalogGallery from './ui/CatalogGallery'
import TemplatePicker from './ui/TemplatePicker'
import WelcomeScreen from './ui/WelcomeScreen'
import { usePhotoStore } from './store/usePhotoStore'

function App() {
  // Photo mode (phase 22): only the scene and the photo bar; the editor comes back on leaving.
  const photo = usePhotoStore((state) => state.active)
  // Phase 24: a crosshair cursor while choosing a seat.
  const picking = useSeatViewStore((state) => state.picking)
  // Phase 43: the arrow keys walk from seat to seat (also in photo mode).
  useSeatWalkKeys()
  return (
    <div className="app">
      <main className={picking && !photo ? 'app__scene app__scene--picking' : 'app__scene'}>
        <StadiumCanvas />
        {!photo && <CameraButtons />}
        {!photo && <Notice />}
        {!photo && <SeatMapLegend />}
        {!photo && <SeatViewBar />}
        <PhotoBar />
        <GeminiDialog />
        <WelcomeScreen />
        <CatalogGallery />
        <TemplatePicker />
      </main>
      {!photo && <EditorPanel />}
    </div>
  )
}

export default App
