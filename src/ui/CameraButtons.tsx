// Camera buttons in the corner of the 3D scene: zoom in, zoom out and
// "see the whole stadium". They only send requests (useCameraStore); the scene moves the camera.

import { useCameraStore } from '../store/useCameraStore'

export default function CameraButtons() {
  const zoom = useCameraStore((state) => state.zoom)
  const frameStadium = useCameraStore((state) => state.frameStadium)

  return (
    <div className="camera-buttons" role="group" aria-label="Câmera">
      <button
        type="button"
        className="camera-buttons__button"
        title="Aproximar (ou use a roda do mouse / dois dedos no touchpad)"
        aria-label="Aproximar"
        onClick={() => zoom('in')}
      >
        +
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title="Afastar (ou use a roda do mouse / dois dedos no touchpad)"
        aria-label="Afastar"
        onClick={() => zoom('out')}
      >
        −
      </button>
      <button
        type="button"
        className="camera-buttons__button"
        title="Ver o estádio inteiro"
        aria-label="Ver o estádio inteiro"
        onClick={frameStadium}
      >
        ⌖
      </button>
    </div>
  )
}
