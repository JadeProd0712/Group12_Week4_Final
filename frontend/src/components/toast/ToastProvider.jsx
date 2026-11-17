import { useCallback, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { ToastContext } from './toast-context'
import Toast from './Toast'

const MAX_VISIBLE = 3
let nextId = 0

/**
 * The ONE place that shows toasts (rules: docs/UX_STANDARDS.md §1).
 *
 * - Max 3 visible. A 4th pushes out the oldest one that isn't "pending".
 * - Duplicates (same `key`, or same type + title + message) don't stack:
 *   the existing toast updates, restarts its timer and shows ×2, ×3…
 * - update(id, …) turns a "pending" toast into the result in place.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const toastsRef = useRef([]) // always-current copy, so show() can return an id right away

  const commit = useCallback((next) => {
    toastsRef.current = next
    setToasts(next)
  }, [])

  const show = useCallback(
    (input) => {
      const list = toastsRef.current
      const key = input.key ?? `${input.type}|${input.title}|${input.message ?? ''}`
      const existing = list.find((t) => t.key === key)

      if (existing) {
        const sameContent =
          existing.type === input.type && existing.title === input.title && existing.message === input.message
        const updated = {
          ...existing,
          ...input,
          key,
          count: sameContent ? existing.count + 1 : 1,
          version: existing.version + 1, // restarts the timer + border animation
        }
        commit(list.map((t) => (t.id === existing.id ? updated : t)))
        return existing.id
      }

      const toast = { ...input, id: ++nextId, key, count: 1, version: 0 }
      const next = [...list, toast]
      while (next.length > MAX_VISIBLE) {
        // remove the oldest non-pending toast (never the one we just added)
        const older = next.slice(0, -1)
        const index = older.findIndex((t) => t.type !== 'pending')
        next.splice(index === -1 ? 0 : index, 1)
      }
      commit(next)
      return toast.id
    },
    [commit],
  )

  const update = useCallback(
    (id, patch) => {
      const list = toastsRef.current
      if (!list.some((t) => t.id === id)) return show(patch) // it was already dismissed
      commit(list.map((t) => (t.id === id ? { ...t, ...patch, count: 1, version: t.version + 1 } : t)))
      return id
    },
    [commit, show],
  )

  const dismiss = useCallback((id) => commit(toastsRef.current.filter((t) => t.id !== id)), [commit])

  const api = useMemo(
    () => ({
      show,
      update,
      dismiss,
      success: (options) => show({ ...options, type: 'success' }),
      error: (options) => show({ ...options, type: 'error' }),
      pending: (options) => show({ ...options, type: 'pending' }),
      info: (options) => show({ ...options, type: 'info' }),
    }),
    [show, update, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Toasts are NEVER at the bottom (they would cover the floating nav on phones).
          phones: top center, 12px side margins · tablet/desktop: top right, 24px from the edge.
          Both sit just below the 64px top bar (and the phone's notch / safe area). */}
      <section
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+76px)] z-[120] flex flex-col gap-2.5 md:inset-x-auto md:right-6 md:w-[380px]"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </section>
    </ToastContext.Provider>
  )
}
