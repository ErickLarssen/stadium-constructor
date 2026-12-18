// The screen effects of photo mode (phase 38, step 3): while they are on, PhotoEffects puts here how to
// draw one frame with all of them, and "Salvar foto" (PhotoCapture) uses it instead of a plain drawing.

export const photoEffectsState: { render: (() => void) | null } = { render: null }
