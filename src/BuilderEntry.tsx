// Phase 44, step 1: the builder, loaded only when someone opens it (React.lazy in main.tsx).
// Opening the stadium (link, browser save or default) and the auto-save start here, once, when this
// part of the site is loaded: the home never touches the stadium.

import App from './App'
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

export default App
