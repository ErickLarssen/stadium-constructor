// Phase 44: the home ("/") or the builder ("/construtor", or any address with a shared link "#s=").

import { lazy, Suspense } from 'react'
import Home from './home/Home'
import { usePage } from './navigation/navigate'

// The builder (scene, panel, stores) is downloaded only when it is opened.
const Builder = lazy(() => import('./BuilderEntry'))

export default function Root() {
  const page = usePage()
  if (page === 'home') return <Home />
  return (
    <Suspense
      fallback={
        <div className="page-loading" role="status">
          Carregando o construtor…
        </div>
      }
    >
      <Builder />
    </Suspense>
  )
}
