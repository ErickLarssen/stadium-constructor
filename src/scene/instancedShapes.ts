// The unit shapes of the scenery (phase 20) and their plain material: each piece of the
// landscape and of the elements around the stadium is one of them, moved, turned and stretched
// (InstancedPieces.tsx).

import { BoxGeometry, ConeGeometry, CylinderGeometry, MeshLambertMaterial, PlaneGeometry, SphereGeometry } from 'three'

// Unit shapes, 1 x 1 x 1, with the base at y = 0.
export const BOX = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
export const PEAK = new ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0)
export const DOME = new SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1)
export const TRUNK = new CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0)
export const ROUND_CROWN = new SphereGeometry(0.5, 8, 6).translate(0, 0.5, 0)
export const PINE_CROWN = new ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0)

/** A flat square 1 x 1, lying on the ground (for marks, roads and parking lots). */
export const FLAT_SQUARE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

export const PLAIN = new MeshLambertMaterial({ color: '#ffffff' })
