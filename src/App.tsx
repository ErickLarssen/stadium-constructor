// Root component: the 3D scene on the left, the editor panel on the right.
import StadiumCanvas from './scene/StadiumCanvas'
import CameraButtons from './ui/CameraButtons'
import EditorPanel from './ui/EditorPanel'
import Notice from './ui/Notice'
import TemplatePicker from './ui/TemplatePicker'
import WelcomeScreen from './ui/WelcomeScreen'

function App() {
  return (
    <div className="app">
      <main className="app__scene">
        <StadiumCanvas />
        <CameraButtons />
        <Notice />
        <WelcomeScreen />
        <TemplatePicker />
      </main>
      <EditorPanel />
    </div>
  )
}

export default App
