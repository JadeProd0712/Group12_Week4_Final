import { useEffect, useRef } from 'react'
import { useToast } from '@/hooks/useToast'

/**
 * "Waking up the server…" while the API client waits for a sleeping backend (see api/axios.js).
 * The buttons keep their own "Sending…/Signing in…" state; this explains WHY it takes longer.
 */
export default function WakeNotice() {
  const toast = useToast()
  const id = useRef(null)
  useEffect(() => {
    const start = () => {
      if (id.current) return
      id.current = toast.pending({
        key: 'server-wake',
        title: 'Waking up the server…',
        message: 'This can take up to a minute the first time. Please wait.',
      })
    }
    const end = () => {
      if (!id.current) return
      toast.dismiss(id.current)
      id.current = null
    }
    window.addEventListener('cleartrack:wake-start', start)
    window.addEventListener('cleartrack:wake-end', end)
    return () => {
      window.removeEventListener('cleartrack:wake-start', start)
      window.removeEventListener('cleartrack:wake-end', end)
    }
  }, [toast])
  return null
}
