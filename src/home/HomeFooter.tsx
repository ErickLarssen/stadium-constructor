// Phase 44, step 5: the footer of the home (docs/HOME.md, section 8): the site name, short links,
// the notice that the stadiums are fictional and a discreet mention of the creator.

import type { MouseEvent } from 'react'
import { type BuilderIntent, goTo } from '../navigation/navigate'

/** A link that opens the builder in this tab (and still works as a normal link: new tab, copy). */
function openBuilder(intent: BuilderIntent | null) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    goTo('builder', intent)
  }
}

/** The LinkedIn mark, drawn by hand (no icon library). */
function LinkedInIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <rect x="0.5" y="0.5" width="15" height="15" rx="2.5" fill="none" stroke="currentColor" />
      <rect x="3.6" y="6.4" width="1.9" height="6" fill="currentColor" />
      <circle cx="4.55" cy="4.4" r="1.1" fill="currentColor" />
      <path d="M7.4 6.4h1.8v.9c.4-.7 1.1-1.1 2.1-1.1 1.6 0 2.3 1 2.3 2.8v3.4h-1.9V9.3c0-.9-.3-1.4-1-1.4-.8 0-1.3.6-1.3 1.5v3H7.4z" fill="currentColor" />
    </svg>
  )
}

export default function HomeFooter() {
  return (
    <footer className="home-footer">
      <div className="home-footer__top">
        <p className="home-footer__name">Construtor de Estádios</p>
        <nav aria-label="Rodapé">
          <ul className="home-footer__links">
            <li>
              <a href="/construtor" onClick={openBuilder(null)}>
                Começar
              </a>
            </li>
            <li>
              <a href="/construtor" onClick={openBuilder('new-stadium')}>
                Modelos prontos
              </a>
            </li>
            <li>
              <a href="#como-funciona">Como funciona</a>
            </li>
          </ul>
        </nav>
      </div>
      <p className="home-footer__notice">Estádios fictícios, sem vínculo com clubes reais.</p>
      <div className="home-footer__bottom">
        <p className="home-footer__credit">
          Criado por{' '}
          <a href="https://ericksilva.site" target="_blank" rel="noopener noreferrer">
            Erick Silva
          </a>
          <a className="home-footer__icon" href="https://www.linkedin.com/in/ericklarssen" target="_blank" rel="noopener noreferrer" aria-label="Erick Silva no LinkedIn">
            <LinkedInIcon />
          </a>
        </p>
        <p className="home-footer__fonts">Fontes Michroma e Saira, sob a licença SIL Open Font License.</p>
      </div>
    </footer>
  )
}
