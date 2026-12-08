// Whether the sun casts shadows right now (photo mode, phase 22). SceneLighting writes it every
// frame; PhotoShadows reads it. A plain object, not React state, like nightAmount.

export const sunShadowState = { casting: false }
