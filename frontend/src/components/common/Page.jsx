import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useNow } from '@/hooks/useData'
import { timeAgo } from '@/lib/format'
import { fadeUp, page, stagger } from '@/lib/motion'
import { card, iconBtn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * Page anatomy (CLAUDE.md "Quality bar"):
 *   <Page>
 *     <PageHeader eyebrow title description action back />
 *     <StatGrid>…</StatGrid>            optional stat strip
 *     <Toolbar>…</Toolbar>              search, chips, filter, sort
 *     content
 *   </Page>
 */
export function Page({ children, className, width = 'default' }) {
  return (
    <motion.div
      variants={page}
      initial="initial"
      animate="animate"
      className={cn(
        'mx-auto w-full space-y-5 px-4 pt-4 pb-6 sm:px-6 md:pt-6',
        width === 'narrow' ? 'max-w-2xl' : width === 'form' ? 'max-w-3xl' : 'max-w-6xl',
        className,
      )}
    >
      {children}
    </motion.div>
  )
}

export function PageHeader({ eyebrow, title, highlight, description, action, back, children }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-2">
        {back && (
          <Link to={back} aria-label="Go back" className={cn(iconBtn, '-ml-2 mt-0.5 shrink-0')}>
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="text-xs font-bold tracking-[0.16em] text-ocean uppercase">{eyebrow}</p>}
          <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.01em] text-navy sm:text-3xl">
            {title} {highlight && <span className="text-ocean">{highlight}</span>}
          </h1>
          {description && <p className="mt-1 text-slate">{description}</p>}
          {children}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </header>
  )
}

/** Stat strip: 2 columns on phones, 4 on desktop. Children fade up one by one. */
export function StatGrid({ children, className }) {
  return (
    <motion.div
      variants={stagger(0.05)}
      initial="hidden"
      animate="show"
      className={cn('grid min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-3 lg:grid-cols-4', className)}
    >
      {children}
    </motion.div>
  )
}

const statTones = {
  ocean: 'bg-ocean-tint text-ocean',
  gold: 'bg-gold/15 text-gold-ink',
  green: 'bg-approved/12 text-green-700',
  amber: 'bg-pending/15 text-amber-800',
  orange: 'bg-orange-100 text-orange-800',
  navy: 'bg-navy/8 text-navy',
}

/** One stat card. If `to` is given, the whole card is a link (with hover lift). */
export function SummaryStat({ icon: Icon, label, value, hint, tone = 'ocean', to, active }) {
  const body = (
    <>
      <span className={cn('grid size-10 place-items-center rounded-xl', statTones[tone])}>
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="mt-3 text-2xl font-extrabold text-navy tabular-nums">{value ?? '—'}</p>
      <p className="text-sm font-medium text-slate">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-slate">{hint}</p>}
    </>
  )
  const classes = cn(
    card,
    'block min-w-0 p-4 transition-[transform,box-shadow,border-color] duration-200',
    to && 'hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.98]',
    active && 'border-ocean ring-2 ring-ocean/15',
  )
  return (
    <motion.div variants={fadeUp} className="min-w-0">
      {to ? (
        <Link to={to} className={classes}>
          {body}
        </Link>
      ) : (
        <div className={classes}>{body}</div>
      )}
    </motion.div>
  )
}

/** A white card section with an optional title row + action. Never nest cards inside. */
export function SectionCard({ title, description, icon: Icon, action, children, className, bodyClassName, id }) {
  return (
    // min-w-0: inside a grid, a card may shrink to the screen width (charts never push it wider)
    <section id={id} className={cn('min-w-0', card, className)}>
      {(title || action) && (
        <div className="flex items-start gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          {Icon && (
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
              <Icon className="size-[18px]" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-navy">{title}</h2>
            {description && <p className="text-sm text-slate">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn('p-4 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

/** "Updated just now" indicator for live (polling) screens. Not a spinner. */
export function LiveIndicator({ updatedAt, fetching, onRefresh, className }) {
  useNow(15_000)
  return (
    <p className={cn('flex items-center gap-2 text-xs font-medium text-slate', className)} aria-live="polite">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-approved opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-approved" />
      </span>
      Live · Updated {updatedAt ? timeAgo(updatedAt) : 'just now'}
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          className="ml-1 inline-flex size-8 items-center justify-center rounded-full hover:bg-accent"
          aria-label="Refresh now"
        >
          <RefreshCw className={cn('size-3.5', fetching && 'animate-spin')} aria-hidden />
        </button>
      )}
    </p>
  )
}

/** Thin progress bar with "x of y" text, e.g. checklist progress. */
export function ProgressBar({ value, total, label, className }) {
  const percent = total ? Math.round((value / total) * 100) : 0
  return (
    <div className={className}>
      {label !== false && (
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate">
          <span>{label ?? 'Checklist'}</span>
          <span className="tabular-nums">
            {value} of {total} done
          </span>
        </div>
      )}
      <div
        className="h-2 overflow-hidden rounded-full bg-accent"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={value}
        aria-label={`${value} of ${total} done`}
      >
        <motion.div
          className={cn('h-full origin-left rounded-full', percent === 100 ? 'bg-approved' : 'bg-ocean')}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: percent / 100 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  )
}
