import { describe, expect, it } from 'vitest'
import { FACADES } from './catalog/facades'
import { ROOFS } from './catalog/roofs'
import { geminiPrompt, PROMPT_MAX_LENGTH, type PhotoScene } from './geminiPrompt'
import type { StadiumSpec } from './spec'
import { STADIUM_TEMPLATES } from './templates'

const DAY: PhotoScene = { time: 'day', crowd: 'full' }
const template = (id: string) => STADIUM_TEMPLATES.find((t) => t.id === id)!.create()

/** The longest text the editor can make: long names, a catalogue roof and facade, every screen, track, towers. */
function busiest(): StadiumSpec {
  const spec = template('modern-arena')
  const roofDesign = [...ROOFS].sort((a, b) => b.hint.length + b.name.length - a.hint.length - a.name.length)[0]
  const facadeDesign = [...FACADES].sort((a, b) => b.hint.length + b.name.length - a.hint.length - a.name.length)[0]
  return {
    ...spec,
    meta: { ...spec.meta, stadiumName: 'E'.repeat(80), clubName: 'C'.repeat(80) },
    roof: { ...spec.roof, style: 'catalog', design: roofDesign.id, structure: 'masts', retractable: { closed: false } },
    facade: { style: 'catalog', design: facadeDesign.id },
    layout: { ...spec.layout, track: { enabled: true, color: '#b5573a' } },
    towers: { style: 'lattice' },
    screens: { positions: ['ends', 'corners', 'center', 'ring'], size: 'large', content: 'rotate' },
    tiers: spec.tiers.map((t) => ({ ...t, seatPattern: { kind: 'rows', colors: ['#5b2a86', '#f5c400', '#ffffff'], band: 2 } })),
    surroundings: { environment: 'countryside' },
  }
}

describe('ready text for Gemini (phase 40)', () => {
  it('asks to keep the camera, the shape, the rings, the roof, the facade, the masts and the colors', () => {
    const text = geminiPrompt(template('compact-arena'), DAY)
    expect(text).toMatch(/^Transforme esta imagem 3D numa fotografia realista/)
    expect(text).toContain('Mantenha EXATAMENTE o mesmo ângulo de câmera')
    for (const word of ['formato do estádio', 'número de anéis', 'formato da cobertura', 'a fachada', 'mastros, torres e postes', 'as cores']) expect(text).toContain(word)
    expect(text).toContain('Não acrescente estruturas ao estádio, não troque cores e não adicione logos, patrocínios nem textos')
  })

  it(`stays within ${PROMPT_MAX_LENGTH} characters, for every template and for the busiest stadium`, () => {
    for (const t of STADIUM_TEMPLATES)
      for (const time of ['day', 'sunset', 'night'] as const) expect(geminiPrompt(t.create(), { time, crowd: 'half' }).length).toBeLessThanOrEqual(PROMPT_MAX_LENGTH)
    expect(geminiPrompt(busiest(), { time: 'sunset', crowd: 'full' }).length).toBeLessThanOrEqual(PROMPT_MAX_LENGTH)
  })

  it('colors by name, never as codes', () => {
    for (const t of STADIUM_TEMPLATES) expect(geminiPrompt(t.create(), DAY)).not.toMatch(/#[0-9a-f]{3,6}/i)
    const text = geminiPrompt(template('d-stand'), DAY)
    expect(text).toContain('vermelho-grená')
  })

  it('only the stadium and club names of the spec; none when they are empty', () => {
    const spec = template('compact-arena')
    const named = geminiPrompt({ ...spec, meta: { ...spec.meta, stadiumName: 'Arena Teste', clubName: 'Clube Teste' } }, DAY)
    expect(named).toContain('do estádio “Arena Teste”, do clube “Clube Teste”')
    const unnamed = geminiPrompt({ ...spec, meta: { ...spec.meta, stadiumName: ' ', clubName: '' } }, DAY)
    expect(unnamed).toContain('fotografia realista de um estádio de futebol.')
    expect(unnamed).not.toContain('do clube “')
    expect(unnamed).not.toContain('do estádio “')
  })

  it('the time of day and the crowd change the scene', () => {
    const spec = template('compact-arena')
    expect(geminiPrompt(spec, { time: 'night', crowd: 'full' })).toContain('à noite')
    expect(geminiPrompt(spec, { time: 'sunset', crowd: 'full' })).toContain('pôr do sol')
    expect(geminiPrompt(spec, { time: 'day', crowd: 'empty' })).toContain('arquibancadas vazias')
    expect(geminiPrompt(spec, { time: 'day', crowd: 'half' })).toContain('meia casa')
  })

  it('describes what the stadium has, and only that', () => {
    const cauldron = geminiPrompt(template('oval-cauldron'), DAY)
    expect(cauldron).toContain('Estádio oval')
    expect(cauldron).toContain('sem cobertura')
    expect(cauldron).toContain('barras de refletores')
    expect(cauldron).not.toContain('telões')
    const modern = geminiPrompt(template('modern-arena'), DAY)
    expect(modern).toContain('três anéis')
    expect(modern).toContain('translúcida')
    expect(modern).toContain('com LED nas cores do clube')
    expect(modern).toContain('telões nos cantos')
    const desert = geminiPrompt(template('desert'), DAY)
    expect(desert).toContain('Estádio quadrado')
    expect(desert).toContain('no deserto')
    // A roof over the sides only still counts as a roof (sectionCoverage).
    const olympic = geminiPrompt(template('olympic'), DAY)
    expect(olympic).toContain('cobertura sobre parte das arquibancadas')
    expect(olympic).toContain('pista de atletismo')
    // Street lights off: not mentioned.
    const off = template('compact-arena')
    expect(geminiPrompt({ ...off, lighting: { ...off.lighting, streetLights: false } }, DAY)).not.toContain('postes de luz em volta')
  })

  it('floodlights the stadium cannot have are not mentioned (the scene does not draw them)', () => {
    const spec = template('oval-cauldron')
    expect(geminiPrompt({ ...spec, lighting: { floodlights: 'roof-edge' } }, DAY)).not.toContain('refletores')
  })

  it('a very full stadium drops the catalogue hints, cuts very long names and lists the screens without places, to fit', () => {
    const spec = busiest()
    const text = geminiPrompt(spec, DAY)
    expect(text).not.toContain(ROOFS.find((r) => r.id === spec.roof.design)!.hint.slice(1, 20))
    // The names of 80 letters are cut (with "…"), the catalogue names stay.
    expect(text).toMatch(/“E+…”/)
    expect(text).toContain('telões;')
    expect(text).toContain(`“${ROOFS.find((r) => r.id === spec.roof.design)!.name}”`)
    expect(text.length).toBeLessThanOrEqual(PROMPT_MAX_LENGTH)
  })

  it('a catalogue roof and facade go by their names and hints', () => {
    const full = busiest()
    const plain = template('compact-arena')
    const spec: StadiumSpec = { ...plain, roof: { ...plain.roof, style: 'catalog', design: full.roof.design }, facade: full.facade, tiers: full.tiers }
    const text = geminiPrompt(spec, DAY)
    expect(text).toContain(`“${ROOFS.find((r) => r.id === spec.roof.design)!.name}”`)
    expect(text).toContain(`“${FACADES.find((f) => f.id === spec.facade!.design)!.name}”`)
    expect(text).toContain(ROOFS.find((r) => r.id === spec.roof.design)!.hint.slice(1, 20))
    expect(text).toContain('cadeiras em desenho nas cores roxo, amarelo e branco')
  })
})

describe('ready text: the surroundings look real too (owner test, 2026-12-18)', () => {
  it('in the city, the buildings must become real buildings, in the same place and height', () => {
    const text = geminiPrompt(template('oval-cauldron'), DAY)
    expect(text).toContain('prédios reais')
    expect(text).toContain('nada de blocos lisos de 3D')
  })

  it('each environment has its own sentence; details near the stadium are allowed, its structure is not changed', () => {
    expect(geminiPrompt(template('desert'), DAY)).toContain('O deserto também deve ficar real')
    expect(geminiPrompt(template('olympic'), DAY)).toContain('O parque também deve ficar real')
    const bare = template('compact-arena')
    const { surroundings: _gone, ...noSurroundings } = bare
    expect(geminiPrompt(noSurroundings, DAY)).toContain('O terreno em volta também deve ficar real')
    const text = geminiPrompt(template('compact-arena'), DAY)
    expect(text).toContain('detalhes do entorno próximo (entradas, grades, calçadas, estacionamento)')
    expect(text).toContain('sem mudar a estrutura do estádio')
  })
})
