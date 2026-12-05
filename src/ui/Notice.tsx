// The message box over the 3D scene (e.g. "Link copiado!" or a warning).
// Reads the message from useNoticeStore.

import { useEffect } from 'react'
import { useNoticeStore } from '../store/useNoticeStore'

export default function Notice() {
  const notice = useNoticeStore((state) => state.current)
  const dismiss = useNoticeStore((state) => state.dismiss)

  // Messages with autoHideMs close by themselves.
  useEffect(() => {
    if (!notice?.autoHideMs) return
    const timer = setTimeout(dismiss, notice.autoHideMs)
    return () => clearTimeout(timer)
  }, [notice, dismiss])

  if (!notice) return null

  return (
    <div className={`notice notice--${notice.tone}`} role={notice.tone === 'warning' ? 'alert' : 'status'}>
      <p className="notice__message">{notice.message}</p>
      {notice.link && (
        <input
          className="notice__link"
          readOnly
          value={notice.link}
          aria-label="Link do estádio"
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
      <div className="notice__actions">
        {notice.action && (
          <button type="button" className="button button--primary" onClick={notice.action.run}>
            {notice.action.label}
          </button>
        )}
        <button type="button" className="button" onClick={dismiss} aria-label="Fechar aviso">
          Fechar
        </button>
      </div>
    </div>
  )
}
