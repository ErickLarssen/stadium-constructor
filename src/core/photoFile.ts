// The file name of a photo (phase 22): the stadium name, made safe for any system, and the date.
// Pure function: no React, no three.js.

/** "Estádio das Dunas" on 2026-12-07 -> "estadio-das-dunas-2026-12-07.png". */
export function photoFileName(stadiumName: string, date: Date): string {
  const slug = stadiumName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${slug || 'estadio'}-${day}.png`
}
