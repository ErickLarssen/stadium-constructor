// The ready text for "Foto realista no Gemini" (phase 40): the site does not make the picture; it saves
// the 3D photo and writes this text, and the user asks Gemini with their own account. The text keeps the
// AI close to the stadium: it asks to keep the camera, the shape and the colors, describes the stadium
// from its StadiumSpec, sets the scene (time of day, crowd), allows only realism and forbids new
// structures, other colors, logos and texts.
//
// Rule (ARQUITETURA.md): only the club and stadium names written in the spec go into the text; never a
// real club, crest or brand. Colors go by name (colorNames.ts), never as codes.
// Pure function: no React, no three.js.
import { colorName } from './colorNames'
import type { CrowdLevel } from './crowd'
import type { TimeOfDay } from './dayNight'
import { facadeDesign } from './catalog/facades'
import { ROOFS } from './catalog/roofs'
import { floodlightBlocker, floodlightTowersBlocker, lightBarsBlocker } from './floodlights'
import { isFullRoof, type StadiumSpec } from './spec'
import { streetLightsOn } from './streetLights'

/** The text must fit a chat box comfortably and stay focused (asked by the owner: about 1,500 characters). */
export const PROMPT_MAX_LENGTH = 1500

export interface PhotoScene {
  time: TimeOfDay
  crowd: CrowdLevel
}

type Layout = StadiumSpec['layout']['shape']
const SHAPES: Record<Layout, string> = {
  rounded: 'retangular com cantos arredondados',
  rectangular: 'retangular, com quatro arquibancadas retas e os cantos abertos',
  square: 'quadrado',
  oval: 'oval',
  free: 'de planta livre, com contorno irregular',
}
const RINGS = ['', 'um anel de arquibancada', 'dois anéis de arquibancada sobrepostos', 'três anéis de arquibancada sobrepostos']
const ROOF_STYLES: Record<Exclude<StadiumSpec['roof']['style'], 'catalog'>, string> = {
  flat: 'plana',
  metal: 'de chapas metálicas',
  membrane: 'de membrana tensionada',
  arch: 'apoiada em arcos',
}
type FacadeStyle = NonNullable<StadiumSpec['facade']>['style']
const FACADES: Record<Exclude<FacadeStyle, 'catalog'>, string> = {
  concrete: 'de concreto aparente',
  metal: 'de painéis metálicos',
  cushions: 'de almofadas infladas translúcidas',
  truss: 'de treliça metálica aparente',
  glass: 'de vidro',
}
type Floodlights = NonNullable<NonNullable<StadiumSpec['lighting']>['floodlights']>
const FLOODLIGHTS: Record<Floodlights, string> = {
  towers: 'mastros de refletores nos cantos',
  'roof-edge': 'refletores na borda da cobertura',
  ring: 'um anel de luz sob a borda da cobertura',
  bars: 'barras de refletores sobre as laterais',
}
type ScreenPlace = NonNullable<StadiumSpec['screens']>['positions'][number]
const SCREENS: Record<ScreenPlace, string> = {
  ends: 'atrás dos gols',
  corners: 'nos cantos',
  center: 'pendurado sobre o centro do campo',
  ring: 'num anel de LED em volta do estádio',
  halo: 'numa faixa em volta da borda da cobertura',
}
type Environment = NonNullable<StadiumSpec['surroundings']>['environment']
const SURROUNDINGS: Record<Environment, string> = {
  city: 'numa cidade, com ruas, prédios e praças',
  park: 'num parque arborizado',
  countryside: 'no campo, entre pastos e plantações',
  desert: 'no deserto, com areia e pedras',
  mountains: 'num vale entre montanhas',
  coast: 'no litoral, perto do mar',
}
/**
 * The surroundings must look photographed too (owner's test, 2026-12-18: with the realism asked only for
 * the stadium, Gemini kept the city buildings as plain 3D blocks). One sentence per environment; without
 * surroundings, only the ground around.
 */
const SURROUNDINGS_REAL: Record<Environment | 'none', string> = {
  city: 'Os prédios em volta também devem virar prédios reais, de fachadas variadas, com janelas, varandas e telhados, na mesma posição e altura; nada de blocos lisos de 3D.',
  park: 'O parque também deve ficar real: árvores, gramados, caminhos e bancos, nos mesmos lugares.',
  countryside: 'O campo também deve ficar real: pastos, plantações, cercas e estradas de terra, nos mesmos lugares.',
  desert: 'O deserto também deve ficar real: dunas, pedras e vegetação seca, nos mesmos lugares.',
  mountains: 'As montanhas também devem ficar reais, com rocha e mata, no mesmo formato e altura.',
  coast: 'O litoral também deve ficar real: mar, praia e coqueiros, nos mesmos lugares.',
  none: 'O terreno em volta também deve ficar real, sem aparência de 3D.',
}
const TIMES: Record<TimeOfDay, string> = {
  day: 'de dia, com sol e céu claro',
  sunset: 'no pôr do sol, com luz dourada e sombras longas',
  night: 'à noite, com céu escuro e as luzes acesas',
}
const CROWDS: Record<CrowdLevel, string> = {
  empty: 'arquibancadas vazias, sem público',
  half: 'meia casa, com metade das cadeiras ocupadas',
  full: 'estádio lotado, com a torcida nas cores do clube',
}

const quoted = (text: string) => `“${text.trim()}”`
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1).replace(/\.$/, '')
/** "a", "a e b", "a, b e c". */
function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
}

/** How much detail fits: the hints of the catalogue designs go first, then very long names are cut. */
interface Detail {
  hints: boolean
  nameLength: number
  /** Where each screen hangs (false: just "telões"; they show in the photo anyway). */
  screenPlaces: boolean
}

const SHORTER: Detail[] = [
  { hints: true, nameLength: 80, screenPlaces: true },
  { hints: false, nameLength: 80, screenPlaces: true },
  { hints: false, nameLength: 40, screenPlaces: true },
  { hints: false, nameLength: 30, screenPlaces: false },
]
const hintOf = (hint: string, detail: Detail) => (detail.hints ? ` (${lower(hint)})` : '')
const cut = (name: string, detail: Detail) => {
  const trimmed = name.trim()
  return trimmed.length > detail.nameLength ? `${trimmed.slice(0, detail.nameLength - 1).trimEnd()}…` : trimmed
}

function roofText(spec: StadiumSpec, detail: Detail): string {
  const { roof } = spec
  // What is drawn: a roof over some sections only (sectionCoverage) counts, the overall choice alone does not.
  if (floodlightBlocker(spec) !== null) return 'sem cobertura'
  const reach = isFullRoof(roof) ? 'cobertura sobre todas as arquibancadas' : 'cobertura sobre parte das arquibancadas'
  let look: string
  if (roof.style === 'catalog') {
    const design = ROOFS.find((d) => d.id === roof.design)
    look = design ? `no estilo ${quoted(design.name)}${hintOf(design.hint, detail)}, na cor ${colorName(roof.main ?? design.main)}` : ''
  } else look = `${ROOF_STYLES[roof.style]}, na cor ${colorName(roof.color)}`
  const parts = [reach, look]
  if (roof.material === 'translucent') parts.push('translúcida')
  if (roof.structure === 'truss') parts.push('sobre treliças')
  if (roof.structure === 'masts') parts.push('presa por mastros e cabos')
  if (roof.retractable) parts.push(`com teto retrátil ${roof.retractable.closed ? 'fechado' : 'aberto'}`)
  return parts.filter(Boolean).join(', ')
}

function facadeText(spec: StadiumSpec, detail: Detail): string {
  const { facade } = spec
  const led = spec.lighting?.facade ? ', com LED nas cores do clube' : ''
  if (!facade) return `fachada pintada na cor ${colorName(spec.meta.colors.primary)}${led}`
  if (facade.style === 'catalog') {
    const design = facadeDesign(facade.design)
    return design ? `fachada no estilo ${quoted(design.name)}${hintOf(design.hint, detail)}${led}` : `fachada${led}`
  }
  const color = facade.color ? `, na cor ${colorName(facade.color)}` : ''
  return `fachada ${FACADES[facade.style]}${color}${led}`
}

function seatText(spec: StadiumSpec): string {
  const pattern = spec.tiers.find((t) => t.seatPattern)?.seatPattern
  if (pattern) return `cadeiras em desenho nas cores ${list([...new Set(pattern.colors.map(colorName))])}`
  return `cadeiras na cor ${colorName(spec.meta.colors.seat)}`
}

/** The floodlights the scene draws: the chosen kind, unless this stadium cannot have it (then none is drawn). */
function floodlightsDrawn(spec: StadiumSpec): Floodlights | null {
  const kind = spec.lighting?.floodlights
  if (!kind) return null
  if ((kind === 'roof-edge' || kind === 'ring') && floodlightBlocker(spec) !== null) return null
  if (kind === 'towers' && floodlightTowersBlocker(spec) !== null) return null
  if (kind === 'bars' && lightBarsBlocker(spec) !== null) return null
  return kind
}

/**
 * The ready text for Gemini, in Portuguese, from the stadium and the photo-mode options. When the full
 * text is longer than PROMPT_MAX_LENGTH, it is written again with less detail (SHORTER).
 */
export function geminiPrompt(spec: StadiumSpec, scene: PhotoScene): string {
  let text = ''
  for (const detail of SHORTER) {
    text = writePrompt(spec, scene, detail)
    if (text.length <= PROMPT_MAX_LENGTH) break
  }
  return text
}

function writePrompt(spec: StadiumSpec, scene: PhotoScene, detail: Detail): string {
  const { colors } = spec.meta
  const [stadiumName, clubName] = [cut(spec.meta.stadiumName, detail), cut(spec.meta.clubName, detail)]
  const who = [stadiumName && `do estádio ${quoted(stadiumName)}`, clubName && `do clube ${quoted(clubName)}`].filter(Boolean).join(', ')

  const ask =
    `Transforme esta imagem 3D numa fotografia realista${who ? ` ${who}` : ' de um estádio de futebol'}. ` +
    'Mantenha EXATAMENTE o mesmo ângulo de câmera, o enquadramento e a proporção da imagem, o formato do estádio, ' +
    'o número de anéis, o formato da cobertura, a fachada, os mastros, torres e postes, e as cores.'

  const stadium = [
    `Estádio ${SHAPES[spec.layout.shape]}`,
    RINGS[spec.tiers.length],
    roofText(spec, detail),
    facadeText(spec, detail),
    seatText(spec),
  ].filter(Boolean)
  if (spec.layout.track.enabled) stadium.push(`pista de atletismo na cor ${colorName(spec.layout.track.color)}`)
  if (spec.towers) stadium.push(`torres ${spec.towers.style === 'concrete' ? 'de concreto' : 'de treliça'} nos quatro cantos`)
  const lights = [floodlightsDrawn(spec) && FLOODLIGHTS[floodlightsDrawn(spec)!], streetLightsOn(spec) && 'postes de luz em volta'].filter(
    (x): x is string => typeof x === 'string',
  )
  if (lights.length) stadium.push(list(lights))
  if (spec.screens) stadium.push(detail.screenPlaces ? `telões ${list(spec.screens.positions.map((p) => SCREENS[p]))}` : 'telões')
  const where = spec.surroundings ? SURROUNDINGS[spec.surroundings.environment] : 'num terreno plano e aberto'
  const describe = `${stadium.join('; ')}; ${where}. Cores do clube: ${list([...new Set([colorName(colors.primary), colorName(colors.secondary)])])}.`

  const sceneText = `Cena: ${TIMES[scene.time]}; ${CROWDS[scene.crowd]}. Céu e luz coerentes com a hora.`
  // Details near the stadium are welcome (owner's test, 2026-12-18: entrances, perimeter and parking made it better).
  const realism =
    'Pode acrescentar realismo: texturas reais, pessoas, carros, árvores, reflexos e detalhes do entorno próximo (entradas, grades, calçadas, estacionamento), sem mudar a estrutura do estádio. ' +
    SURROUNDINGS_REAL[spec.surroundings?.environment ?? 'none']
  const forbid = 'Não acrescente estruturas ao estádio, não troque cores e não adicione logos, patrocínios nem textos além dos que já aparecem na imagem.'

  return [ask, describe, sceneText, realism, forbid].join('\n\n')
}
