// Root component: the 3D scene on the left, the editor panel on the right.
import StadiumCanvas from './scene/StadiumCanvas'
import EditorPanel from './ui/EditorPanel'

function App() {
  return (
    <div className="app">
      <main className="app__scene">
        <StadiumCanvas />
      </main>
      <EditorPanel />
    </div>
  )
}

export default App
