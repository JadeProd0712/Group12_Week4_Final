import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchNotifications, fetchOptions } from '@/api/clearance'

/** How often live screens refresh. Polling pauses automatically while the tab is hidden. */
export const LIVE_INTERVAL = 12_000

/** Options for useQuery that keep a screen "live" (status changes show up without refreshing). */
export const live = { refetchInterval: LIVE_INTERVAL, refetchIntervalInBackground: false, refetchOnWindowFocus: true }

/** Choice lists (statuses, field types, document type names) — rarely change → cached for 10 minutes. */
export function useOptions() {
  return useQuery({ queryKey: ['options'], queryFn: fetchOptions, staleTime: 10 * 60_000 })
}

/** The bell: latest notifications + unread count, refreshed every 12s. */
export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => fetchNotifications({ page_size: 20 }),
    ...live,
  })
}

/** Waits until the user stops typing (300ms) before searching. */
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Re-renders every 30s so "Updated 1 min ago" labels stay correct. */
export function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(timer)
  }, [interval])
  return now
}
