// Camera buttons in the corner of the 3D scene: zoom in, zoom out and
// "see the whole stadium", and day/night (useViewStore). They only send requests (useCameraStore); the scene moves the camera.

import { useCameraStore } from '../store/useCameraStore'
import { usePhotoStore } from '../store/usePhotoStore'
import { useViewStore } from '../store/useViewStore'
import { useSeatViewStore } from '../store/useSeatViewStore'

export default function CameraButtons() {
  const zoom = useCameraStore((state) => state.zoom)
  const frameStadium = useCameraStore((state) => state.frameStadium)
  const night = useViewStore((state) => state.night)
  const toggleNight = useViewStore((state) => state.toggleNight)
  const enterPhoto = usePhotoStore((state) => state.enter)
  // Phase 24: sitting on a seat. Zooming makes no sense there; "Ver o estádio inteiro" stands up.
  const seated = useSeatViewStore((state) => state.seat !== null)
  const startPicking = useSeatViewStore((state) => state.startPicking)
  const standUp = useSeatViewStore((state) => state.standUp)

  return (
    <div className="camera-buttons" role="group" aria-label="Câmera">
      <button
        type="button"
        className="camera-buttons__button"
        title="Aproximar (ou use a roda do mouse / dois dedos no touchpad)"
        aria-label="Aproximar"
        disabled={seated}
        onClick={() => zoom('in')}
      >
        +
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title="Afastar (ou use a roda do mouse / dois dedos no touchpad)"
        aria-label="Afastar"
        disabled={seated}
        onClick={() => zoom('out')}
      >
        −
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title="Ver o estádio inteiro"
        aria-label="Ver o estádio inteiro"
        onClick={seated ? standUp : frameStadium}
      >
        ⌖
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title={night ? 'Ver de dia' : 'Ver de noite'}
        aria-label={night ? 'Ver de dia' : 'Ver de noite'}
        aria-pressed={night}
        onClick={toggleNight}
      >
        {night ? '☀' : '☾'}
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title="Modo foto: esconde o painel para tirar uma foto do estádio"
        aria-label="Modo foto"
        onClick={enterPhoto}
      >
        📷
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title="Sentar numa cadeira: clique numa cadeira para ver o jogo dali"
        aria-label="Sentar numa cadeira"
        aria-pressed={seated}
        onClick={startPicking}
      >
        💺
      </button>
    </div>
  )
}
