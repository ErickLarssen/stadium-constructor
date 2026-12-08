// "Novo estádio": a blank stadium or one of the ready-made templates (core/templates.ts).
// Choosing replaces the stadium being edited, as one step that "Desfazer" brings back.

import { useEffect, useMemo, useRef } from 'react'
import { computeCapacity } from '../core/capacity'
import { createDefaultSpec } from '../core/spec'
import { STADIUM_TEMPLATES } from '../core/templates'
import { useNoticeStore } from '../store/useNoticeStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { useTemplatePickerStore } from '../store/useTemplatePickerStore'

const seats = (count: number) => `${count.toLocaleString('pt-BR')} lugares`

export default function TemplatePicker() {
  const open = useTemplatePickerStore((state) => state.open)
  const close = useTemplatePickerStore((state) => state.close)
  const loadSpec = useStadiumStore((state) => state.loadSpec)
  const undo = useStadiumStore((state) => state.undo)
  const show = useNoticeStore((state) => state.show)
  const dismiss = useNoticeStore((state) => state.dismiss)
  const firstButton = useRef<HTMLButtonElement>(null)

  // The seats of each choice: computed once (the templates never change).
  const choices = useMemo(
    () => [
      { id: 'blank', name: 'Em branco', description: 'O estádio simples de sempre: um anel nos quatro lados.', colors: ['#7d7768', '#d9d9d9'], create: createDefaultSpec },
      ...STADIUM_TEMPLATES,
    ].map((choice) => ({ ...choice, seats: computeCapacity(choice.create()) })),
    [],
  )

  useEffect(() => {
    if (!open) return
    firstButton.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  if (!open) return null

  function choose(choice: (typeof choices)[number]) {
    loadSpec(choice.create())
    close()
    show({
      tone: 'info',
      message: choice.id === 'blank' ? 'Novo estádio criado.' : `Modelo "${choice.name}" aplicado. Mude o que quiser.`,
      action: {
        label: 'Desfazer',
        run: () => {
          undo()
          dismiss()
        },
      },
      autoHideMs: 6000,
    })
  }

  return (
    <div className="welcome" onClick={(event) => event.target === event.currentTarget && close()}>
      <div className="welcome__card templates" role="dialog" aria-modal="true" aria-labelledby="templates-title">
        <h1 id="templates-title" className="welcome__title">
          Novo estádio
        </h1>
        <p className="welcome__intro">Comece em branco ou de um modelo pronto. O estádio atual é substituído (dá para desfazer).</p>
        <ul className="templates__list">
          {choices.map((choice, index) => (
            <li key={choice.id}>
              <button ref={index === 0 ? firstButton : undefined} type="button" className="templates__choice" onClick={() => choose(choice)}>
                <span className="templates__swatch" aria-hidden="true">
                  <span style={{ background: choice.colors[0] }} />
                  <span style={{ background: choice.colors[1] }} />
                </span>
                <span className="templates__text">
                  <strong>{choice.name}</strong>
                  <span>{choice.description}</span>
                  <span className="templates__seats">{seats(choice.seats)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="welcome__actions">
          <button type="button" className="button" onClick={close}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
