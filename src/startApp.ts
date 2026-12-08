// What happens when the site opens: choose the stadium (link, saved or default),
// show a message if needed and start the auto-save.
// The decision itself is a pure function with tests (persistence/startup.ts);
// this file only connects it to the browser (address, storage) and to the stores.

import type { StadiumSpec } from './core/spec'
import { startAutoSave } from './persistence/autoSave'
import { BACKUP_KEY, getBrowserStorage, readSaved, type StorageLike, writeSaved } from './persistence/localSave'
import { linkDataFromHash } from './persistence/shareLink'
import { chooseStartSpec, type StartupNotice } from './persistence/startup'
import { hasSeenWelcome } from './persistence/welcome'
import { useNoticeStore } from './store/useNoticeStore'
import { useStadiumStore } from './store/useStadiumStore'
import { useWelcomeStore } from './store/useWelcomeStore'

/** Removes "#s=..." from the address without reloading, so a reload shows your edits. */
function clearLinkFromAddress() {
  const { pathname, search } = window.location
  window.history.replaceState(null, '', pathname + search)
}

function showStartupNotice(notice: StartupNotice, storage: StorageLike | null) {
  const { show, dismiss } = useNoticeStore.getState()
  switch (notice) {
    case 'shared-loaded':
      show({
        tone: 'info',
        message: 'Você abriu um estádio compartilhado. O seu estádio anterior foi guardado.',
        action: {
          label: 'Voltar ao meu estádio',
          run: () => {
            const backup = readSaved(storage, BACKUP_KEY)
            if (backup?.ok) useStadiumStore.getState().loadSpec(backup.spec)
            dismiss()
          },
        },
      })
      break
    case 'link-invalid':
      show({
        tone: 'warning',
        message: 'Este link está incompleto ou corrompido. Abrimos o seu último estádio.',
      })
      break
    case 'save-invalid':
      show({
        tone: 'warning',
        message: 'Não foi possível abrir o estádio salvo neste navegador. Começamos com o estádio padrão.',
      })
      break
  }
}

/**
 * Opens the stadium from the address (or the saved one).
 * `firstOpen`: on the first open the history starts empty; when a link is pasted
 * later in the same tab, opening it can be undone.
 */
function openFromAddress(storage: StorageLike | null, firstOpen: boolean) {
  const linkData = linkDataFromHash(window.location.hash)
  if (!firstOpen && linkData === null) return

  // Later opens: save the current stadium first, so the backup is up to date.
  if (!firstOpen) writeSaved(storage, useStadiumStore.getState().spec)

  const choice = chooseStartSpec(linkData, readSaved(storage))
  if (choice.backup) writeSaved(storage, choice.backup, BACKUP_KEY)
  if (linkData !== null) clearLinkFromAddress()

  const apply = (spec: StadiumSpec) =>
    firstOpen ? useStadiumStore.getState().setSpec(spec) : useStadiumStore.getState().loadSpec(spec)
  if (firstOpen || choice.source === 'link') apply(choice.spec)
  if (choice.benchesNotice) useStadiumStore.setState({ benchesNotice: choice.benchesNotice })

  // Save right away what was opened (a link becomes "your" current stadium).
  writeSaved(storage, choice.spec)
  if (choice.notice) showStartupNotice(choice.notice, storage)

  // First visit in this browser: show the welcome screen.
  if (firstOpen && !hasSeenWelcome(storage)) {
    useWelcomeStore.getState().show(choice.source === 'link' ? 'shared' : 'new')
  }
}

export function startApp() {
  const storage = getBrowserStorage()
  openFromAddress(storage, true)
  // A link pasted in a tab that is already open only changes the "#", without reloading.
  window.addEventListener('hashchange', () => openFromAddress(storage, false))
  startAutoSave(storage)
}
