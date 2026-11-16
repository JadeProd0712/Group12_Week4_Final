import { useContext } from 'react'
import { ToastContext } from '@/components/toast/toast-context'

/**
 * Global toasts (rules: docs/UX_STANDARDS.md §1).
 *
 *   const toast = useToast()
 *   toast.success({ title: 'Saved', message: 'Your changes were saved.' })
 *   const id = toast.pending({ key: 'save', title: 'Saving…' })
 *   toast.update(id, { type: 'error', title: 'Couldn’t save', message: '…' })
 */
export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside <ToastProvider>')
  return context
}
