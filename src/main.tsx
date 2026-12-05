import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { createLargeStadiumSpec } from './core/testStadiums'
import { startApp } from './startApp'
import { useStadiumStore } from './store/useStadiumStore'

// Development only: ?estadio=grande loads the ~67 thousand seat test stadium
// (performance check), WITHOUT saving it over your stadium. This block does not exist in the published site.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('estadio') === 'grande') {
  useStadiumStore.getState().setSpec(createLargeStadiumSpec())
} else {
  // Open the stadium from the link, the browser save or the default; then auto-save.
  startApp()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
