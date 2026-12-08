// Superellipse (phase 25): the curve |x/a|^n + |z/b|^n = 1, used by the oval stadium.
// Pure functions: no React, no three.js.
//
// n = 2 is the ellipse (the oval of before, unchanged); a bigger n makes the corners "squarer",
// closer to a rectangle with rounded corners. The points use the angle t of the usual form
//   x = a · sign(cos t) · |cos t|^(2/n)        z = b · sign(sin t) · |sin t|^(2/n)
// For n = 2 every formula here is written so it gives exactly the same numbers as the old ellipse
// code (Math.sqrt for the root, and powers of 1 that change nothing): old ovals stay identical.

/**
 * Limits of the exponent n. Not a number from REFERENCIAS.md: it is a geometry decision of the
 * project (docs/ARQUITETURA.md, "Planta por superelipse (Fase 25)"). Above 6, the steps in the
 * diagonals of the corners get more than ~26% deeper than in the middle of the sides.
 */
export const OVAL_EXPONENT = { ellipse: 2, max: 6 } as const

/** The n-th root of a number ≥ 0 (Math.sqrt for n = 2, so the ellipse keeps its exact numbers). */
export function nthRoot(value: number, n: number): number {
  return n === 2 ? Math.sqrt(value) : value ** (1 / n)
}

/** sign(v) · |v|^p. */
function signedPower(value: number, p: number): number {
  return p === 1 ? value : Math.sign(value) * Math.abs(value) ** p
}

/** The point of the curve at angle t (semi-axes a along x, b along z). */
export function superellipsePoint(a: number, b: number, n: number, t: number): [number, number] {
  const p = 2 / n
  return [a * signedPower(Math.cos(t), p), b * signedPower(Math.sin(t), p)]
}

/** Angle t (0 to π/2) where the curve crosses the line x = h (h ≥ a: 0). */
export function superellipseAngleAtX(a: number, n: number, h: number): number {
  return Math.acos(Math.min(1, signedPower(h / a, n / 2)))
}

/** Angle t (0 to π/2) where the curve crosses the line z = h (h ≥ b: π/2). */
export function superellipseAngleAtZ(b: number, n: number, h: number): number {
  return Math.asin(Math.min(1, signedPower(h / b, n / 2)))
}

/** How far along z the curve goes at x (0 ≤ x ≤ a): b · (1 − (x/a)^n)^(1/n). */
export function superellipseZAtX(a: number, b: number, n: number, x: number): number {
  return b * nthRoot(Math.max(0, 1 - (x / a) ** n), n)
}
