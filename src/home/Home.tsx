// Phase 44: the home page, before the builder (docs/HOME.md). Step 3: the opening (image marquee and
// magnetic button). Step 4: the 3D stadium. Step 5: the footer.

import { type MouseEvent, useState } from 'react'
import { goTo } from '../navigation/navigate'
import { getBrowserStorage, hasSavedStadium } from '../persistence/saveKeys'
import { HOME_IMAGES } from './homeImages'
import MagneticButton from './MagneticButton'
import MarqueeHero from './MarqueeHero'
import HomeFooter from './HomeFooter'
import ShowcaseSection from './ShowcaseSection'
import './home.css'

/** A link that opens the builder in this tab (and keeps working as a normal link: new tab, copy). */
function openBuilder(intent: 'new-stadium' | null) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    goTo('builder', intent)
  }
}

export default function Home() {
  // A stadium saved in this browser: offer to continue it (the builder opens it as always).
  const [saved] = useState(() => hasSavedStadium(getBrowserStorage()))

  return (
    <div className="home">
      <MarqueeHero images={HOME_IMAGES} label="Abertura: estádios fictícios feitos no construtor">
        <p className="home__eyebrow">Construtor de Estádios</p>
        <h1 className="home__title">O estádio do seu clube, do jeito que você sonhou</h1>
        <p className="home__lead">
          Arquibancadas, anéis, cobertura e as cores do clube, em 3D, direto no navegador. Sem cadastro: o estádio vai inteiro no link.
        </p>
        <div className="home__actions">
          {saved ? (
            <>
              <MagneticButton href="/construtor" onClick={openBuilder(null)}>
                Continuar meu estádio
              </MagneticButton>
              <a className="home__secondary" href="/construtor" onClick={openBuilder('new-stadium')}>
                Começar um novo
              </a>
            </>
          ) : (
            <MagneticButton href="/construtor" onClick={openBuilder(null)}>
              Começar a construir
            </MagneticButton>
          )}
        </div>
      </MarqueeHero>
      <ShowcaseSection />
      <HomeFooter />
    </div>
  )
}
