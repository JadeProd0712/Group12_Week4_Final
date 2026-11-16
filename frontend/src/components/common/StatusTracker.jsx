import { motion } from 'motion/react'
import { Check, RotateCcw, XCircle } from 'lucide-react'
import { STATUS, TRACK } from '@/config/status'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Visual status tracker for a request.
 *   <StatusTracker status="UNDER_REVIEW" />                       horizontal (compact, cards/headers)
 *   <StatusTracker status="UNDER_REVIEW" history={…} vertical />   vertical with dates (detail page)
 *
 * Happy path: Submitted → Under Review → Approved → Ready for Claim → Claimed.
 * Side states: Needs Revision (shown on Under Review), Rejected / Cancelled (stop the line).
 */
function stepState(status, step) {
  const special = { NEEDS_REVISION: 'UNDER_REVIEW' }
  const current = special[status] ?? status
  const stopped = status === 'REJECTED' || status === 'CANCELLED'
  const index = TRACK.indexOf(step)
  const currentIndex = TRACK.indexOf(current)
  if (stopped) return 'stopped'
  if (status === 'CLAIMED') return 'done'
  if (index < currentIndex) return 'done'
  if (index === currentIndex) return status === 'NEEDS_REVISION' ? 'attention' : 'current'
  return 'upcoming'
}

function Dot({ state, size = 'md' }) {
  const big = size === 'md'
  return (
    <span
      className={cn(
        'relative z-10 grid shrink-0 place-items-center rounded-full border-2 transition-colors duration-300',
        big ? 'size-8' : 'size-6',
        state === 'done' && 'border-approved bg-approved text-white',
        state === 'current' && 'border-ocean bg-white text-ocean',
        state === 'attention' && 'border-orange-500 bg-orange-50 text-orange-700',
        (state === 'upcoming' || state === 'stopped') && 'border-line bg-white text-slate',
      )}
    >
      {state === 'done' && <Check className={big ? 'size-4' : 'size-3.5'} strokeWidth={3} aria-hidden />}
      {state === 'current' && (
        <>
          <span className="size-2.5 rounded-full bg-ocean" />
          <span className="absolute inset-0 animate-ping rounded-full border-2 border-ocean opacity-40 motion-reduce:hidden" />
        </>
      )}
      {state === 'attention' && <RotateCcw className={big ? 'size-4' : 'size-3'} aria-hidden />}
    </span>
  )
}

export default function StatusTracker({ status, history = [], vertical = false, className }) {
  const stopped = status === 'REJECTED' || status === 'CANCELLED'
  const dateFor = (step) => [...history].reverse().find((h) => h.to_status === step)?.created_at

  if (vertical) {
    return (
      <ol className={cn('relative', className)} aria-label="Request progress">
        {TRACK.map((step, i) => {
          const state = stepState(status, step)
          const label = state === 'attention' ? 'Needs Revision' : STATUS[step].label
          const when = dateFor(step)
          return (
            <li key={step} className="relative flex gap-3 pb-6 last:pb-0" aria-current={state === 'current' || state === 'attention' ? 'step' : undefined}>
              {i < TRACK.length - 1 && (
                <span aria-hidden className="absolute top-8 bottom-0 left-[15px] w-0.5 overflow-hidden rounded bg-line">
                  <motion.span
                    className="block h-full w-full origin-top bg-approved"
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: state === 'done' ? 1 : 0 }}
                    transition={{ duration: 0.5, delay: i * 0.08 }}
                  />
                </span>
              )}
              <Dot state={state} />
              <div className="min-w-0 pt-1">
                <p className={cn('font-semibold', state === 'upcoming' || stopped ? 'text-slate' : 'text-navy', state === 'attention' && 'text-orange-800')}>
                  {label}
                </p>
                <p className="text-sm text-slate">
                  {when ? formatDateTime(when) : state === 'current' ? 'In progress' : state === 'attention' ? 'Waiting for you' : stopped ? '—' : 'Not yet'}
                </p>
              </div>
            </li>
          )
        })}
        {stopped && (
          <li className="mt-4 flex items-center gap-3 rounded-xl bg-danger-tint px-3 py-2.5 text-sm font-semibold text-red-700">
            <XCircle className="size-5" aria-hidden /> {STATUS[status].label}
            {dateFor(status) && <span className="font-normal">· {formatDateTime(dateFor(status))}</span>}
          </li>
        )}
      </ol>
    )
  }

  // Horizontal compact tracker
  return (
    <div className={className}>
      <ol className="flex items-center" aria-label="Request progress">
        {TRACK.map((step, i) => {
          const state = stepState(status, step)
          return (
            <li key={step} className={cn('flex items-center', i < TRACK.length - 1 && 'flex-1')}>
              <span className="sr-only">
                {STATUS[step].label}: {state === 'done' ? 'done' : state === 'current' ? 'current step' : state === 'attention' ? 'needs revision' : 'not yet'}
              </span>
              <Dot state={state} size="sm" />
              {i < TRACK.length - 1 && (
                <span aria-hidden className="mx-1 h-0.5 flex-1 overflow-hidden rounded bg-line">
                  <motion.span
                    className="block h-full origin-left bg-approved"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: state === 'done' ? 1 : 0 }}
                    transition={{ duration: 0.45, delay: i * 0.08 }}
                  />
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <div className="mt-2 hidden justify-between text-xs font-semibold text-slate sm:flex" aria-hidden>
        {TRACK.map((step) => (
          <span key={step} className="w-16 text-center first:text-left last:text-right">
            {STATUS[step].label}
          </span>
        ))}
      </div>
    </div>
  )
}
