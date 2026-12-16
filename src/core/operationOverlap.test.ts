// Phase 33, step 6: with everything around the stadium on, in every template, with and without a
// plaza and with a lot, nothing lands on anything else.
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { perimeter, TURNSTILE } from './perimeter'
import { stadiumExtents } from './site'
import type { StadiumSpec } from './spec'
import { STALL_DEPTH, STALL_WIDTH } from './surroundingElements'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { METRO, SHELTER, STOP_BANDS, transport } from './transport'

type Box = { name: string; x0: number; x1: number; z0: number; z1: number }

const ALL = { fence: true, turnstiles: true, teamBuses: true, tvAndVip: true, transport: true }

function settings(base: StadiumSpec): [string, StadiumSpec][] {
  const ext = stadiumExtents(base)
  return [
    ['sem praça', { ...base, operation: ALL }],
    ['com praça e ruas', { ...base, surroundings: { environment: 'city', elements: ['plaza', 'streets'] }, operation: ALL }],
    ['com lote e rua oeste', { ...base, site: { length: ext.north + ext.south + 100, width: ext.east + ext.west + 100, offsetX: 0, offsetZ: 0, streets: ['west', 'north'] }, operation: ALL }],
  ]
}

/** An axis-aligned box around something rotated by `angle` (w along it, d across). */
function around(name: string, x: number, z: number, angle: number, w: number, d: number): Box {
  const dx = Math.abs(Math.cos(angle)) * (w / 2) + Math.abs(Math.sin(angle)) * (d / 2)
  const dz = Math.abs(Math.sin(angle)) * (w / 2) + Math.abs(Math.cos(angle)) * (d / 2)
  return { name, x0: x - dx, x1: x + dx, z0: z - dz, z1: z + dz }
}

function boxes(spec: StadiumSpec): Box[] {
  const p = perimeter(spec, computeCapacity(spec))
  const out: Box[] = p.banks.map((b, i) => around(`catracas ${i}`, b.x, b.z, b.angle + Math.PI / 2, b.width, TURNSTILE.length))
  if (p.team && 'buses' in p.team) out.push({ name: 'ônibus', x0: p.team.x1, x1: p.team.x2, z0: p.team.bayZ, z1: p.team.wallZ })
  if (p.tv && 'trucks' in p.tv) out.push({ name: 'TV', x0: p.tv.x1, x1: p.tv.x2, z0: p.tv.outZ, z1: p.tv.wallZ })
  if (p.vip && 'stalls' in p.vip) {
    p.vip.stalls.forEach(([x, z], i) => out.push({ name: `vaga ${i}`, x0: x - STALL_WIDTH / 2, x1: x + STALL_WIDTH / 2, z0: z - STALL_DEPTH / 2, z1: z + STALL_DEPTH / 2 }))
  }
  const t = transport(spec)!
  if (t.stop) out.push(around('ponto', t.stop.x, t.stop.z, t.stop.along, SHELTER.length, STOP_BANDS.shelter + STOP_BANDS.boarding))
  out.push(around('metrô', t.metro.x, t.metro.z, t.metro.along, METRO.length + 2, METRO.opening + 2 * METRO.wall + 2))
  return out
}

describe('nothing around the stadium overlaps (phase 33, step 6)', () => {
  for (const template of STADIUM_TEMPLATES) {
    for (const [label, spec] of settings(createFromTemplate(template.id))) {
      it(`${template.id}, ${label}`, () => {
        const all = boxes(spec)
        const clashes: string[] = []
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const [a, b] = [all[i], all[j]]
            if (a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6) clashes.push(`${a.name} × ${b.name}`)
          }
        }
        expect(clashes).toEqual([])
      })
    }
  }
})

describe('stadiums saved before phase 33 still open the same', () => {
  it('a link without the operation, or with only the step 1 fields, opens and draws nothing new', async () => {
    const { specFromLinkData, specToLinkData } = await import('../persistence/shareLink')
    const old = createFromTemplate('oval-cauldron')
    const back = specFromLinkData(specToLinkData(old))
    expect(back.ok && back.spec.operation).toBeFalsy()
    expect(perimeter(old, computeCapacity(old)).banks).toEqual([])
    expect(transport(old)).toBeNull()
    // Step 1 links had only fence and turnstiles.
    const step1 = { ...old, operation: { fence: true, turnstiles: true } }
    const reopened = specFromLinkData(specToLinkData(step1))
    expect(reopened.ok && reopened.spec.operation).toEqual({ fence: true, turnstiles: true })
  })
})
