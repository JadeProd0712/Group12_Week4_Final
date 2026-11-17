import { useEffect } from 'react'
import { site } from '@/config/site'

/**
 * The ONE rule for browser tab titles:
 *   usePageTitle('My requests')  → "My requests | ClearTrack"
 *   usePageTitle()               → "ClearTrack"   (Welcome and Login show only the app name)
 */
export function pageTitle(page) {
  return page ? `${page} | ${site.name}` : site.name
}

export function usePageTitle(page) {
  useEffect(() => {
    document.title = pageTitle(page)
  }, [page])
}
