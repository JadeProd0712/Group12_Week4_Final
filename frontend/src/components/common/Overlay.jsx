import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { TriangleAlert, X } from 'lucide-react'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { ease } from '@/lib/motion'
import { btn, iconBtn } from '@/lib/styles'
import { cn } from '@/lib/utils'
import LoadingButton from './LoadingButton'

/*
 * Overlays (UX standard §5). Every overlay:
 *  - closes with Escape and by tapping the dim background (unless `dismissible` is false),
 *  - keeps keyboard focus inside while open and returns it to the trigger on close,
 *  - stops the page behind from scrolling.
 *
 *  Sheet         → bottom sheet on phones, floating side drawer from the right on tablet/desktop.
 *                  Use for menus, filters, notifications, forms and details.
 *  Dialog        → small centered box. ConfirmDialog → "Are you sure?" with a named action.
 */

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
let openCount = 0

function useOverlayBehavior(open, panelRef, onClose, dismissible) {
  // Scroll lock (counted, so nested overlays don't unlock too early)
  useEffect(() => {
    if (!open) return
    openCount += 1
    document.body.style.overflow = 'hidden'
    return () => {
      openCount -= 1
      if (openCount === 0) document.body.style.overflow = ''
    }
  }, [open])

  // BUG FIX (phones): the latest onClose/dismissible are kept in refs, so the effect below runs
  // ONLY when the overlay opens or closes. Before, callers passed a new onClose function on every
  // render, so each keystroke in a form inside a sheet re-ran this effect: focus jumped back to
  // the trigger and then to the first field, which closed the on-screen keyboard every keystroke.
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  useEffect(() => {
    onCloseRef.current = onClose
    dismissibleRef.current = dismissible
  })

  // Focus in (once), focus trap, Escape, focus return (once, on close)
  useEffect(() => {
    if (!open) return
    const trigger = document.activeElement
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (panel?.contains(document.activeElement)) return // the user is already typing inside
      const target = panel?.querySelector('[data-autofocus]') ?? panel?.querySelector(FOCUSABLE) ?? panel
      target?.focus({ preventScroll: true })
    })
    const onKey = (event) => {
      if (event.key === 'Escape' && dismissibleRef.current) {
        event.stopPropagation()
        onCloseRef.current()
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const nodes = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null)
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKey)
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
    }
  }, [open, panelRef])
}

function Backdrop({ onClick }) {
  return (
    <motion.div
      aria-hidden
      className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onClick}
    />
  )
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  children,
  footer,
  side = 'auto',
  dismissible = true,
  wide = false,
  className,
}) {
  const panelRef = useRef(null)
  const titleId = useId()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const reduceMotion = useReducedMotion()
  const fromRight = side === 'right' || (side === 'auto' && isDesktop)
  useOverlayBehavior(open, panelRef, onClose, dismissible)

  const hidden = fromRight ? { x: '105%' } : { y: '100%' }
  const transition = { type: 'tween', duration: 0.25, ease }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80]">
          <Backdrop onClick={dismissible ? onClose : undefined} />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={reduceMotion ? { opacity: 0 } : hidden}
            animate={reduceMotion ? { opacity: 1 } : { x: 0, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : hidden}
            transition={transition}
            drag={!fromRight && dismissible && !reduceMotion ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 600) onClose()
            }}
            className={cn(
              'absolute flex flex-col bg-white shadow-lift outline-none',
              fromRight
                ? cn('inset-y-3 right-3 rounded-3xl', wide ? 'w-[min(560px,calc(100vw-24px))]' : 'w-[min(440px,calc(100vw-24px))]')
                : 'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[28px] pb-[env(safe-area-inset-bottom)]',
              className,
            )}
          >
            {!fromRight && (
              <div className="flex justify-center pt-2.5 pb-1" aria-hidden>
                <span className="h-1.5 w-11 rounded-full bg-line" />
              </div>
            )}
            <header className={cn('flex items-start gap-3 px-5', fromRight ? 'pt-5 pb-3' : 'pt-2 pb-3')}>
              {Icon && (
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
                  <Icon className="size-5" aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id={titleId} className="text-lg font-bold text-navy">
                  {title}
                </h2>
                {description && <p className="mt-0.5 text-sm text-slate">{description}</p>}
              </div>
              {dismissible && (
                <button type="button" onClick={onClose} aria-label="Close" className={cn(iconBtn, '-mt-1 -mr-2 text-slate')}>
                  <X className="size-5" aria-hidden />
                </button>
              )}
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
            {footer && <footer className="border-t border-line bg-white px-5 py-4 sm:rounded-b-3xl">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Dialog({ open, onClose, title, description, icon: Icon, tone = 'default', children, footer, dismissible = true }) {
  const panelRef = useRef(null)
  const titleId = useId()
  const descId = useId()
  useOverlayBehavior(open, panelRef, onClose, dismissible)

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] grid place-items-center p-4">
          <Backdrop onClick={dismissible ? onClose : undefined} />
          <motion.div
            ref={panelRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease }}
            className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-lift outline-none"
          >
            {Icon && (
              <span
                className={cn(
                  'grid size-12 place-items-center rounded-2xl',
                  tone === 'danger' ? 'bg-danger-tint text-red-700' : tone === 'success' ? 'bg-approved/12 text-green-700' : 'bg-ocean-tint text-ocean',
                )}
              >
                <Icon className="size-6" aria-hidden />
              </span>
            )}
            <h2 id={titleId} className={cn('text-xl font-bold text-navy', Icon && 'mt-4')}>
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1.5 text-slate">
                {description}
              </p>
            )}
            {children && <div className="mt-4">{children}</div>}
            {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/**
 * Confirmation for destructive / irreversible actions. Names the action:
 *   <ConfirmDialog open title="Reject this request?" confirmLabel="Reject" tone="danger" ... />
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  loadingText,
  cancelLabel = 'Cancel',
  tone = 'default',
  icon,
  loading = false,
  children,
}) {
  return (
    <Dialog
      open={open}
      onClose={loading ? () => {} : onClose}
      dismissible={!loading}
      title={title}
      description={description}
      tone={tone}
      icon={icon ?? (tone === 'danger' ? TriangleAlert : undefined)}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={loading} className={btn.outline}>
            {cancelLabel}
          </button>
          <LoadingButton
            variant={tone === 'danger' ? 'danger' : 'gold'}
            loading={loading}
            loadingText={loadingText}
            onClick={onConfirm}
            data-autofocus={tone === 'danger' ? undefined : true}
          >
            {confirmLabel}
          </LoadingButton>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
