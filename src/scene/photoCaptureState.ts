// The photo taken at once (phase 40, step 2a): while the scene is on screen, PhotoCapture puts here how to
// draw one frame (with the effects of "Acabamento realista" when they are on) and read it as a PNG data URL.
// The Gemini click needs it inside the click, before the new tab sends this one to the background.

export const photoCaptureState: { capture: (() => string) | null } = { capture: null }
