// The bar of photo mode (phase 22), at the bottom of the scene: save the photo or leave.
// Esc leaves too. The options of the next steps (time of day, crowd, shadows) go here.

import { useEffect } from 'react'
import { usePhotoStore } from '../store/usePhotoStore'

export default function PhotoBar() {
  const active = usePhotoStore((state) => state.active)
  const exit = usePhotoStore((state) => state.exit)
  const requestCapture = usePhotoStore((state) => state.requestCapture)

  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') exit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, exit])

  if (!active) return null

  return (
    <div className="photo-bar" role="toolbar" aria-label="Modo foto">
      <span className="photo-bar__title">📷 Modo foto</span>
      <span className="photo-bar__hint">Arraste para escolher o ângulo.</span>
      <button type="button" className="button button--primary" onClick={requestCapture}>
        Salvar foto
      </button>
      <button type="button" className="button" onClick={exit}>
        Sair
      </button>
    </div>
  )
}
