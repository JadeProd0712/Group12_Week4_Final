import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'

// How long each type stays (ms). Pending never auto-closes — it gets updated.
const DURATION = { success: 4000, info: 4000, error: 7000, pending: null }

const TYPES = {
  success: { icon: CheckCircle2, color: 'var(--color-approved)', iconClass: 'bg-approved/12 text-green-700', role: 'status', border: 'border-l-approved' },
  error: { icon: XCircle, color: 'var(--color-rejected)', iconClass: 'bg-rejected/10 text-red-700', role: 'alert', border: 'border-l-rejected' },
  pending: { icon: Loader2, color: 'var(--color-pending)', iconClass: 'bg-pending/15 text-amber-700', role: 'status', border: 'border-l-pending' },
  info: { icon: Info, color: 'var(--color-ocean)', iconClass: 'bg-ocean/10 text-ocean', role: 'status', border: 'border-l-ocean' },
}

export default function Toast({ toast, onDismiss }) {
  const reduceMotion = useReducedMotion()
  const isMobile = !useMediaQuery('(min-width: 768px)')
  const type = TYPES[toast.type] ?? TYPES.info
  const Icon = type.icon
  const duration = toast.duration ?? DURATION[toast.type]
  const [paused, setPaused] = useState(false)

  // Auto-dismiss timer that pauses on hover/focus and restarts on update.
  const remaining = useRef(duration)
  useEffect(() => {
    remaining.current = duration
  }, [toast.version, duration])

  useEffect(() => {
    if (!duration || paused) return
    const startedAt = Date.now()
    const timer = setTimeout(() => onDismiss(toast.id), remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current -= Date.now() - startedAt
    }
  }, [paused, toast.version, duration, toast.id, onDismiss])

  // phones: slide down from the top · tablet/desktop: slide in from the right
  const offscreen = isMobile ? { opacity: 0, y: -24 } : { opacity: 0, x: 48 }

  return (
    <motion.div
      layout
      role={type.role}
      initial={offscreen}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ ...offscreen, transition: { duration: 0.18 } }}
      transition={{ type: 'tween', duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0, right: 0.6 }}
      onDragEnd={(_, info) => info.offset.x > 80 && onDismiss(toast.id)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        'pointer-events-auto relative flex gap-3 rounded-2xl border border-line bg-white py-3.5 pr-12 pl-3.5 shadow-lift',
        reduceMotion && `border-l-4 ${type.border}`,
      )}
    >
      {/* Animated border in the type color. For timed toasts it traces away as the
          timer runs out; for pending toasts a short segment circles the edge. */}
      {!reduceMotion && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
          <rect
            key={toast.version}
            x="1"
            y="1"
            rx="15"
            ry="15"
            pathLength="100"
            fill="none"
            stroke={type.color}
            strokeWidth="2"
            className={duration ? 'toast-border-timer' : 'toast-border-orbit'}
            style={{
              width: 'calc(100% - 2px)',
              height: 'calc(100% - 2px)',
              animationDuration: duration ? `${duration}ms` : undefined,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </svg>
      )}

      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', type.iconClass)}>
        <Icon className={cn('size-5', toast.type === 'pending' && 'animate-spin')} aria-hidden />
      </span>

      <div className="min-w-0 flex-1 pt-0.5">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          {toast.title}
          {toast.count > 1 && (
            <span className="rounded-full bg-surface px-1.5 py-0.5 text-[11px] font-bold text-slate" aria-label={`${toast.count} times`}>
              ×{toast.count}
            </span>
          )}
        </p>
        {toast.message && <p className="mt-0.5 text-sm text-slate">{toast.message}</p>}
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action.onClick()
              onDismiss(toast.id)
            }}
            className="mt-2 text-sm font-semibold text-ocean hover:underline"
          >
            {toast.action.label}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="absolute top-1.5 right-1.5 grid size-10 place-items-center rounded-full text-slate hover:bg-surface hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
    </motion.div>
  )
}
