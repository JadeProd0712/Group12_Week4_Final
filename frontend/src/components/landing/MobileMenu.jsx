import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, LogIn, X } from 'lucide-react'
import { landingNav, site } from '@/config/site'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * Bottom-sheet menu for phones/tablets — easier to reach with one thumb than
 * a top dropdown. Close it by tapping outside, the X, Escape, or dragging down.
 */
export default function MobileMenu({ open, onClose, active }) {
  const sheetRef = useRef(null)
  const closeButtonRef = useRef(null)

  // While open: Escape closes, Tab stays inside the sheet (focus trap),
  // the page behind can't scroll, and focus returns to the ☰ button on close.
  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement
    closeButtonRef.current?.focus()

    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose()
        return
      }
      if (e.key !== 'Tab' || !sheetRef.current) return
      const focusable = sheetRef.current.querySelectorAll('a[href], button:not([disabled])')
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.()
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-navy/40 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-x-0 bottom-0 z-[70] rounded-t-[28px] bg-white px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-lift lg:hidden"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'tween', duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => info.offset.y > 100 && onClose()}
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-line" aria-hidden />

            <div className="mt-3 flex items-center justify-between">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-ocean">Menu</p>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="grid size-12 place-items-center rounded-full bg-surface text-navy"
              >
                <X className="size-5" />
              </button>
            </div>

            <ul className="mt-2 divide-y divide-line">
              {landingNav.map((link) => (
                <li key={link.id}>
                  <a
                    href={`#${link.id}`}
                    onClick={onClose}
                    className={cn(
                      'flex min-h-14 items-center justify-between text-lg font-semibold',
                      active === link.id ? 'text-ocean' : 'text-navy',
                    )}
                  >
                    {link.label}
                    <ChevronRight className="size-5 text-slate" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>

            <Link to="/login" className={cn(btn.gold, 'mt-5 h-14 w-full')}>
              <LogIn className="size-4" aria-hidden /> Log in
            </Link>
            <p className="mt-4 text-center text-xs text-slate">Official {site.tagline}</p>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
