// Root component: the 3D scene on the left, the editor panel on the right.
import StadiumCanvas from './scene/StadiumCanvas'
import CameraButtons from './ui/CameraButtons'
import EditorPanel from './ui/EditorPanel'
import Notice from './ui/Notice'
import PhotoBar from './ui/PhotoBar'
import SeatMapLegend from './ui/SeatMapLegend'
import TemplatePicker from './ui/TemplatePicker'
import WelcomeScreen from './ui/WelcomeScreen'
import { usePhotoStore } from './store/usePhotoStore'

function App() {
  // Photo mode (phase 22): only the scene and the photo bar; the editor comes back on leaving.
  const photo = usePhotoStore((state) => state.active)
  return (
    <div className="app">
      <main className="app__scene">
        <StadiumCanvas />
        {!photo && <CameraButtons />}
        {!photo && <Notice />}
        {!photo && <SeatMapLegend />}
        <PhotoBar />
        <WelcomeScreen />
        <TemplatePicker />
      </main>
      {!photo && <EditorPanel />}
    </div>
  )
}

export default App
