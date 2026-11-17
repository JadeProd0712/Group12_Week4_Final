import { useEffect } from 'react'
import { useToast } from '@/hooks/useToast'

/** Shows "New version available · Refresh" when a new deploy is ready (see main.jsx + public/sw.js). */
export default function UpdateNotice() {
  const toast = useToast()
  useEffect(() => {
    const onReady = () =>
      toast.info({
        key: 'app-update',
        title: 'New version available',
        message: 'Refresh to get the latest ClearTrack.',
        duration: 60_000,
        action: { label: 'Refresh', onClick: () => window.location.reload() },
      })
    window.addEventListener('cleartrack:update-ready', onReady)
    return () => window.removeEventListener('cleartrack:update-ready', onReady)
  }, [toast])
  return null
}
