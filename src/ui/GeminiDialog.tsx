// The window after "Foto realista no Gemini" (phase 40, step 2b): the three steps (with the name of the
// photo just saved), the ready text in a box the user can read and edit, "Copiar de novo", and the
// warnings (an AI reading of the stadium; the free Gemini has a daily limit). If the copy of the click
// failed, it says to copy from the box. Closing it (button or Esc) leaves photo mode as it was.

import { useEffect, useRef, useState } from 'react'
import type { GeminiResult } from '../core/geminiPhoto'
import { usePhotoStore } from '../store/usePhotoStore'
import { copyNow } from './geminiClick'

function Card({ result, close }: { result: GeminiResult; close: () => void }) {
  const [text, setText] = useState(result.text)
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle')
  const box = useRef<HTMLTextAreaElement>(null)

  function copyAgain() {
    const copied = copyNow(text)
    setCopyState(copied ? 'done' : 'failed')
    // Failed: select the text, so Ctrl+C copies it.
    if (!copied) box.current?.select()
  }

  return (
    <div className="welcome__card gemini" role="dialog" aria-modal="true" aria-labelledby="gemini-title">
      <h1 id="gemini-title" className="welcome__title">
        Foto realista no Gemini
      </h1>
      {!result.copied && (
        <p className="gemini__alert" role="alert">
          Não foi possível copiar o texto sozinho. Copie o texto do campo abaixo (clique nele, Ctrl+A e Ctrl+C).
        </p>
      )}
      <ol className="welcome__steps">
        <li>
          No Gemini, anexe a foto baixada{result.saved ? <> (<strong className="gemini__file">{result.fileName}</strong>)</> : null}.
        </li>
        <li>Cole o texto (Ctrl+V).</li>
        <li>Envie.</li>
      </ol>
      {!result.saved && <p className="gemini__alert">A foto não foi baixada: use "Salvar foto" e anexe o arquivo no Gemini.</p>}
      <label className="gemini__label" htmlFor="gemini-text">
        Texto pronto (pode editar)
      </label>
      <textarea
        id="gemini-text"
        ref={box}
        className="gemini__text"
        value={text}
        rows={9}
        onChange={(event) => {
          setText(event.target.value)
          setCopyState('idle')
        }}
      />
      <p className="welcome__intro gemini__note">
        A imagem é uma interpretação da IA e pode mudar detalhes do seu estádio. O Gemini gratuito tem um limite de imagens por dia.
      </p>
      <div className="welcome__actions">
        <span className="gemini__copied" aria-live="polite">
          {copyState === 'done' && 'Texto copiado.'}
          {copyState === 'failed' && 'Não deu para copiar: o texto está selecionado, use Ctrl+C.'}
        </span>
        <button type="button" className="button" onClick={copyAgain}>
          Copiar de novo
        </button>
        <button type="button" className="button button--primary welcome__start" onClick={close} autoFocus>
          Fechar
        </button>
      </div>
    </div>
  )
}

export default function GeminiDialog() {
  const result = usePhotoStore((state) => state.gemini)
  const setGemini = usePhotoStore((state) => state.setGemini)

  // Esc closes the window (PhotoBar leaves photo mode on Esc only when the window is closed).
  useEffect(() => {
    if (!result) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setGemini(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [result, setGemini])

  if (!result) return null
  return (
    <div className="welcome">
      {/* A new click gives a new result: the card starts again with its text. */}
      <Card key={`${result.fileName}:${result.text}`} result={result} close={() => setGemini(null)} />
    </div>
  )
}
