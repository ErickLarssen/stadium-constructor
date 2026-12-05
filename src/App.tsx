// Root component: the 3D scene with the interface on top of it.
import StadiumCanvas from './scene/StadiumCanvas'
import CapacityBadge from './ui/CapacityBadge'

function App() {
  return (
    <div className="app">
      <StadiumCanvas />
      <CapacityBadge />
    </div>
  )
}

export default App
