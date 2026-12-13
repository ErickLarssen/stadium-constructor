// The "Terreno" section (phase 32): limit the stadium to a lot, its sizes, where the stadium is in it,
// and (step 2) which sides face a street. It only reads and changes the StadiumSpec through the store.

import { useMemo } from 'react'
import { type Extents, type Site, SITE_SIDES, type SiteSide, siteMargins, siteNeeds, siteRanges, streetOverhangs } from '../core/site'
import { type SiteSize, STREET_CLEARANCE } from '../core/siteLimits'
import { useStadiumStore } from '../store/useStadiumStore'
import SliderControl from './SliderControl'

const SIDE_LABELS: Record<SiteSide, string> = { north: 'Norte', south: 'Sul', east: 'Leste', west: 'Oeste' }
const STREET_LABELS: Record<SiteSide, string> = { north: 'ao norte', south: 'ao sul', east: 'a leste', west: 'a oeste' }
const meters = (value: number) => `${Math.round(value)} m`
/** Position: how much more room the lot has on one side than on the other. */
const shift = (value: number, plus: string, minus: string) => (Math.round(value) === 0 ? 'no meio' : `${Math.abs(Math.round(value))} m mais ${value > 0 ? plus : minus}`)

export default function SiteControls() {
  const site = useStadiumStore((state) => state.spec.site)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const facade = useStadiumStore((state) => state.spec.facade)
  const exits = useStadiumStore((state) => state.spec.exits)
  const towers = useStadiumStore((state) => state.spec.towers)
  const setSite = useStadiumStore((state) => state.setSite)
  const updateSite = useStadiumStore((state) => state.updateSite)
  const measures = useMemo(() => {
    if (!site) return null
    const spec = { tiers, field, layout, roof, facade, exits, towers, site }
    return { needs: siteNeeds(spec), hang: streetOverhangs(spec) }
  }, [site, tiers, field, layout, roof, facade, exits, towers])

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Terreno</h2>
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input type="checkbox" checked={site !== undefined} onChange={(event) => setSite(event.target.checked)} />
          Limitar a um lote
        </label>
      </div>
      {!site || !measures ? (
        <p className="slider-control__hint">Sem lote, o estádio pode crescer à vontade.</p>
      ) : (
        <SiteFields site={site} needs={measures.needs} hang={measures.hang} onChange={updateSite} />
      )}
    </section>
  )
}

function SiteFields({ site, needs, hang, onChange }: { site: Site; needs: Extents; hang: Extents; onChange: (change: Partial<SiteSize>) => void }) {
  const ranges = siteRanges(site, needs)
  const margins = siteMargins(site, needs)
  const streets = new Set(site.streets ?? [])
  const toggleStreet = (side: SiteSide, on: boolean) => {
    const next = SITE_SIDES.filter((s) => (s === side ? on : streets.has(s)))
    onChange({ streets: next.length > 0 ? next : undefined })
  }
  return (
    <>
      <SliderControl label="Comprimento (norte–sul)" value={site.length} range={ranges.length} format={meters} onChange={(length) => onChange({ length })} />
      <SliderControl label="Largura (leste–oeste)" value={site.width} range={ranges.width} format={meters} onChange={(width) => onChange({ width })} />
      <SliderControl label="Lote, norte–sul" value={site.offsetX} range={ranges.offsetX} format={(value) => shift(value, 'ao norte', 'ao sul')} onChange={(offsetX) => onChange({ offsetX })} />
      <SliderControl label="Lote, leste–oeste" value={site.offsetZ} range={ranges.offsetZ} format={(value) => shift(value, 'a leste', 'a oeste')} onChange={(offsetZ) => onChange({ offsetZ })} />
      <p className="slider-control__hint">Lados que dão para uma rua:</p>
      <div className="choice-rows site-streets">
        {SITE_SIDES.map((side) => (
          <label key={side} className="choice-rows__check">
            <input type="checkbox" checked={streets.has(side)} onChange={(event) => toggleStreet(side, event.target.checked)} />
            Rua {STREET_LABELS[side]}
          </label>
        ))}
      </div>
      <p className="slider-control__hint">Sobra entre o estádio e a borda do lote:</p>
      <ul className="site-margins">
        {SITE_SIDES.map((side) => {
          const over = margins[side] < -0.05
          const hanging = !over && hang[side] > 0.05
          return (
            <li key={side} className={over ? 'site-margins__over' : hanging ? 'site-margins__hang' : undefined}>
              <span>{SIDE_LABELS[side]}</span>
              <span>{over ? `passa ${Math.ceil(-margins[side])} m` : hanging ? `balanço ${Math.ceil(hang[side])} m` : meters(Math.floor(margins[side]))}</span>
            </li>
          )
        })}
      </ul>
      <p className="slider-control__hint">
        Conta tudo o que ocupa o chão ou passa por cima dele: arquibancadas, fachada, beiral, mastros, rampas e torres.
        {streets.size > 0 && ` Sobre a rua pode avançar só o que fica acima de ${STREET_CLEARANCE.toLocaleString('pt-BR')} m, até o outro lado dela; ali a fachada começa a essa altura.`}
      </p>
    </>
  )
}
