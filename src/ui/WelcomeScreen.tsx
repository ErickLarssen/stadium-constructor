// The short welcome card shown on the first visit (and by the "?" button).
// Closing it is remembered in the browser (persistence/welcome.ts).

import { useEffect, useRef } from 'react'
import { getBrowserStorage } from '../persistence/localSave'
import { markWelcomeSeen } from '../persistence/welcome'
import { useTemplatePickerStore } from '../store/useTemplatePickerStore'
import { useWelcomeStore } from '../store/useWelcomeStore'

export default function WelcomeScreen() {
  const open = useWelcomeStore((state) => state.open)
  const variant = useWelcomeStore((state) => state.variant)
  const closeStore = useWelcomeStore((state) => state.close)
  const startButton = useRef<HTMLButtonElement>(null)
  const openTemplates = useTemplatePickerStore((state) => state.show)

  function close() {
    markWelcomeSeen(getBrowserStorage())
    closeStore()
  }

  // When it opens: focus "Começar" (Enter closes it) and let Esc close it too.
  useEffect(() => {
    if (!open) return
    startButton.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        markWelcomeSeen(getBrowserStorage())
        closeStore()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, closeStore])

  if (!open) return null

  return (
    <div className="welcome">
      <div className="welcome__card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <h1 id="welcome-title" className="welcome__title">
          Bem-vindo ao Construtor de Estádios!
        </h1>
        {variant === 'shared' && (
          <p className="welcome__intro">Este é o estádio que compartilharam com você. Mude o que quiser: ele vira seu.</p>
        )}
        <ol className="welcome__steps">
          <li>
            <strong>Olhe em volta:</strong> arraste para girar, use a roda do mouse (ou dois dedos no touchpad) ou os
            botões + e − no canto da tela para aproximar, e o botão direito para mover.
          </li>
          <li>
            <strong>Monte o seu estádio</strong> no painel à direita: anéis, lados e cantos, cobertura e as cores do
            clube. Cada lado pode ter medidas próprias ou um paredão de camarotes, e cada anel ou setor pode ter cores próprias. Se a
            viabilidade avisar algo fora da norma, "Ajustar às normas" corrige só o que passou do limite. No formato
            "Livre", arraste os pontos da curva para desenhar o seu estádio.
          </li>
          <li>
            <strong>Compartilhe:</strong> "Copiar link" gera um link com o seu estádio. Tudo é salvo sozinho neste
            navegador.
          </li>
        </ol>
        <div className="welcome__actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              close()
              openTemplates()
            }}
          >
            Começar de um modelo
          </button>
          <button ref={startButton} type="button" className="button button--primary welcome__start" onClick={close}>
            Começar
          </button>
        </div>
      </div>
    </div>
  )
}
