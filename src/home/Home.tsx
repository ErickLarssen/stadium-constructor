// Phase 44: the home page, before the builder. Step 1: only a placeholder with the way in;
// the opening, the 3D stadium and the footer come in the next steps (docs/HOME.md).

import { goTo } from '../navigation/navigate'
import './home.css'

export default function Home() {
  return (
    <div className="home">
      <main className="home__placeholder">
        <h1 className="home__title">Construtor de Estádios</h1>
        <p className="home__lead">Monte em 3D o estádio do seu clube fictício e compartilhe por link.</p>
        <a
          className="home__button"
          href="/construtor"
          onClick={(event) => {
            event.preventDefault()
            goTo('builder')
          }}
        >
          Começar a construir
        </a>
      </main>
    </div>
  )
}
