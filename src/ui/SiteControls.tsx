// The "Terreno" section (phase 32): limit the stadium to a lot, its sizes and where the stadium is in it.
// It only reads and changes the StadiumSpec through the store.

import { useMemo } from 'react'
import { type Extents, type Site, SITE_SIDES, type SiteSide, siteMargins, siteRanges, stadiumExtents } from '../core/site'
import type { SiteSize } from '../core/siteLimits'
import { useStadiumStore } from '../store/useStadiumStore'
import SliderControl from './SliderControl'

const SIDE_LABELS: Record<SiteSide, string> = { north: 'Norte', south: 'Sul', east: 'Leste', west: 'Oeste' }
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
  const extents = useMemo(() => (site ? stadiumExtents({ tiers, field, layout, roof, facade, exits, towers }) : null), [site, tiers, field, layout, roof, facade, exits, towers])

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Terreno</h2>
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input type="checkbox" checked={site !== undefined} onChange={(event) => setSite(event.target.checked)} />
          Limitar a um lote
        </label>
      </div>
      {!site || !extents ? (
        <p className="slider-control__hint">Sem lote, o estádio pode crescer à vontade.</p>
      ) : (
        <SiteFields site={site} extents={extents} onChange={updateSite} />
      )}
    </section>
  )
}

function SiteFields({ site, extents, onChange }: { site: Site; extents: Extents; onChange: (change: Partial<SiteSize>) => void }) {
  const ranges = siteRanges(site, extents)
  const margins = siteMargins(site, extents)
  return (
    <>
      <SliderControl label="Comprimento (norte–sul)" value={site.length} range={ranges.length} format={meters} onChange={(length) => onChange({ length })} />
      <SliderControl label="Largura (leste–oeste)" value={site.width} range={ranges.width} format={meters} onChange={(width) => onChange({ width })} />
      <SliderControl label="Lote, norte–sul" value={site.offsetX} range={ranges.offsetX} format={(value) => shift(value, 'ao norte', 'ao sul')} onChange={(offsetX) => onChange({ offsetX })} />
      <SliderControl label="Lote, leste–oeste" value={site.offsetZ} range={ranges.offsetZ} format={(value) => shift(value, 'a leste', 'a oeste')} onChange={(offsetZ) => onChange({ offsetZ })} />
      <p className="slider-control__hint">Sobra entre o estádio e a borda do lote:</p>
      <ul className="site-margins">
        {SITE_SIDES.map((side) => (
          <li key={side} className={margins[side] < -0.05 ? 'site-margins__over' : undefined}>
            <span>{SIDE_LABELS[side]}</span>
            <span>{margins[side] < -0.05 ? `passa ${Math.ceil(-margins[side])} m` : meters(Math.floor(margins[side]))}</span>
          </li>
        ))}
      </ul>
      <p className="slider-control__hint">Conta tudo o que ocupa o chão ou passa por cima dele: arquibancadas, fachada, beiral, mastros, rampas e torres.</p>
    </>
  )
}
