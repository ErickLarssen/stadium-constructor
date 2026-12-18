// Color names in Brazilian Portuguese (phase 40): the ready text for the Gemini photo says the colors
// by name, as an image AI follows "vermelho-grená" better than "#7a1f3d". The nearest name is found
// in the CIELAB space, where distance follows what the eye sees (CIE76 ΔE), not the hex digits.
// Pure functions: no React, no three.js.

/** A short list of names a person would use for a club, a seat or a wall (a look: the list itself is a choice). */
export const COLOR_NAMES: readonly { name: string; hex: string }[] = [
  { name: 'branco', hex: '#ffffff' },
  { name: 'branco-gelo', hex: '#eeece4' },
  { name: 'cinza-claro', hex: '#c4c4c4' },
  { name: 'cinza', hex: '#8a8a8a' },
  { name: 'cinza-chumbo', hex: '#4a4d50' },
  { name: 'preto', hex: '#151515' },
  { name: 'vermelho', hex: '#d0201c' },
  { name: 'vermelho-grená', hex: '#7a1f2e' },
  { name: 'vinho', hex: '#5a1428' },
  { name: 'rosa', hex: '#e87aa4' },
  { name: 'laranja', hex: '#ee7a1c' },
  { name: 'terracota', hex: '#b5573a' },
  { name: 'marrom', hex: '#6b4226' },
  { name: 'bege', hex: '#d8c4a0' },
  { name: 'cor de areia', hex: '#c9a66b' },
  { name: 'amarelo', hex: '#f5d90a' },
  { name: 'amarelo-ouro', hex: '#e0a91a' },
  { name: 'verde-limão', hex: '#9acd32' },
  { name: 'verde', hex: '#2e9e3e' },
  { name: 'verde-bandeira', hex: '#1f6b34' },
  { name: 'verde-escuro', hex: '#173d26' },
  { name: 'verde-água', hex: '#3fb6a8' },
  { name: 'azul-petróleo', hex: '#0f5c6e' },
  { name: 'azul-celeste', hex: '#6cb4e4' },
  { name: 'azul', hex: '#1f5fbf' },
  { name: 'azul-royal', hex: '#2341a0' },
  { name: 'azul-marinho', hex: '#16264d' },
  { name: 'roxo', hex: '#5b2a86' },
  { name: 'lilás', hex: '#a98bd0' },
]

/** sRGB hex (#rrggbb or #rgb) to CIELAB (D65 white). */
export function hexToLab(hex: string): [number, number, number] {
  let h = hex.replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  const linear = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const [r, g, b] = linear
  const xyz = [
    (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047,
    0.2126 * r + 0.7152 * g + 0.0722 * b,
    (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883,
  ]
  const [fx, fy, fz] = xyz.map((t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116))
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** The name of the list nearest to this color. */
export function colorName(hex: string): string {
  const [l, a, b] = hexToLab(hex)
  let best = COLOR_NAMES[0]
  let bestDistance = Infinity
  for (const entry of COLOR_NAMES) {
    const [l2, a2, b2] = hexToLab(entry.hex)
    const distance = Math.hypot(l - l2, a - a2, b - b2)
    if (distance < bestDistance) {
      best = entry
      bestDistance = distance
    }
  }
  return best.name
}
