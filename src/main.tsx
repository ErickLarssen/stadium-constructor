import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { createLargeStadiumSpec } from './core/testStadiums'
import { useStadiumStore } from './store/useStadiumStore'

// Development only: ?estadio=grande loads the ~67 thousand seat test stadium
// (performance check). This block does not exist in the published site.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('estadio') === 'grande') {
  useStadiumStore.getState().setSpec(createLargeStadiumSpec())
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
