import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * Keeps filters, search and page number in the URL (?q=juan&status=SUBMITTED&page=2),
 * so refresh and the browser Back button keep them (UX standard §7).
 *
 *   const [state, setState] = useUrlState({ q: '', status: '', page: 1 })
 *   setState({ q: 'juan' })         // also resets page to 1
 */
export function useUrlState(defaults) {
  const [params, setParams] = useSearchParams()
  const defaultsKey = JSON.stringify(defaults)

  const state = useMemo(() => {
    const base = JSON.parse(defaultsKey)
    const result = {}
    for (const [key, fallback] of Object.entries(base)) {
      const raw = params.get(key)
      result[key] = raw === null ? fallback : typeof fallback === 'number' ? Number(raw) || fallback : raw
    }
    return result
  }, [params, defaultsKey])

  const setState = useCallback(
    (patch) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          const base = JSON.parse(defaultsKey)
          const merged = { ...patch }
          if (!('page' in patch) && 'page' in base) merged.page = base.page // new filter → back to page 1
          for (const [key, value] of Object.entries(merged)) {
            if (value === '' || value === null || value === undefined || value === base[key]) next.delete(key)
            else next.set(key, String(value))
          }
          return next
        },
        { replace: true },
      )
    },
    [setParams, defaultsKey],
  )

  return [state, setState]
}
