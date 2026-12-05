// "Copiar link" and "Novo estádio" buttons, at the top of the editor panel.

import { buildShareUrl } from '../persistence/shareLink'
import { useNoticeStore } from '../store/useNoticeStore'
import { useStadiumStore } from '../store/useStadiumStore'

/** How long to wait for the browser to copy before showing the link to copy by hand. */
const COPY_TIMEOUT_MS = 1500

/** Copies text; fails if the browser refuses OR never answers (some wait for a permission). */
function copyText(text: string): Promise<void> {
  if (!navigator.clipboard) return Promise.reject(new Error('no clipboard'))
  return Promise.race([
    navigator.clipboard.writeText(text),
    new Promise<void>((_, reject) => setTimeout(() => reject(new Error('timeout')), COPY_TIMEOUT_MS)),
  ])
}

export default function ShareControls() {
  const resetSpec = useStadiumStore((state) => state.resetSpec)
  const undo = useStadiumStore((state) => state.undo)
  const show = useNoticeStore((state) => state.show)
  const dismiss = useNoticeStore((state) => state.dismiss)

  async function copyLink() {
    const url = buildShareUrl(useStadiumStore.getState().spec, window.location.href)
    try {
      await copyText(url)
      show({ tone: 'info', message: 'Link copiado! Quem abrir esse link vê este estádio.', autoHideMs: 3500 })
    } catch {
      // Some browsers block the clipboard: show the link so it can be copied by hand.
      show({ tone: 'info', message: 'Não foi possível copiar sozinho. Copie o link abaixo:', link: url })
    }
  }

  function newStadium() {
    resetSpec()
    show({
      tone: 'info',
      message: 'Novo estádio criado.',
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
    <div className="editor-panel__share">
      <button type="button" className="button button--primary" onClick={copyLink}>
        🔗 Copiar link
      </button>
      <button type="button" className="button" onClick={newStadium}>
        ＋ Novo estádio
      </button>
    </div>
  )
}
