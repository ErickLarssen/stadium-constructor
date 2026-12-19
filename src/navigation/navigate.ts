// Phase 44, step 1: the browser side of the two pages (home and builder), without a router library.
// The choice itself is the pure function in navigation/page.ts.

import { useEffect, useState } from 'react'
import { linkDataFromHash } from '../persistence/linkHash'
import { builderAddress, BUILDER_PATH, choosePage, HOME_PATH, type Page } from './page'

/** Sent on the window when goTo changes the page (pushState itself sends nothing). */
const NAVIGATE_EVENT = 'construtor:navigate'

/** The page of the current address; on the builder, the address becomes "/construtor" (keeping "#s="). */
export function pageNow(): Page {
  const page = choosePage(window.location, import.meta.env.DEV)
  if (page === 'builder') {
    // An old link ("/#s=...") must stay in the builder after its "#s=" is read and removed.
    const fixed = builderAddress(window.location)
    if (fixed !== null) window.history.replaceState(null, '', fixed)
  }
  return page
}

/** Something to do when the builder opens: "Começar um novo" opens the list of templates. */
export type BuilderIntent = 'new-stadium'
let pendingIntent: BuilderIntent | null = null

/** The intent left by goTo for the builder, once (then it is gone). */
export function takeBuilderIntent(): BuilderIntent | null {
  const intent = pendingIntent
  pendingIntent = null
  return intent
}

/** Goes to a page (a new history entry, so "Voltar" in the browser comes back). */
export function goTo(page: Page, intent: BuilderIntent | null = null): void {
  pendingIntent = page === 'builder' ? intent : null
  const target = page === 'builder' ? BUILDER_PATH : HOME_PATH
  if (window.location.pathname !== target || window.location.hash) window.history.pushState(null, '', target)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
  window.scrollTo(0, 0)
}

/** The page to show, following goTo, the browser's back/forward and a shared link pasted in this tab. */
export function usePage(): Page {
  const [page, setPage] = useState<Page>(pageNow)
  useEffect(() => {
    const follow = () => setPage(pageNow())
    // A link pasted in the address bar of this tab changes only the "#": open the builder (the
    // builder itself then loads the stadium from it).
    const onHash = () => {
      if (linkDataFromHash(window.location.hash) !== null) follow()
    }
    window.addEventListener('popstate', follow)
    window.addEventListener(NAVIGATE_EVENT, follow)
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('popstate', follow)
      window.removeEventListener(NAVIGATE_EVENT, follow)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])
  return page
}
