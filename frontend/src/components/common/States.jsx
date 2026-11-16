import { motion } from 'motion/react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { fadeUp } from '@/lib/motion'
import { btn, card, size } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * EmptyState — shown when there is no data. Always: icon, a one-line message and
 * (when it makes sense) the next action, e.g. "No requests yet" + "New request".
 */
export function EmptyState({ icon: Icon, title, message, action, className, compact = false }) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={fadeUp}
      className={cn(
        'flex flex-col items-center text-center',
        compact ? 'px-4 py-8' : cn(card, 'px-6 py-12'),
        className,
      )}
    >
      {Icon && (
        <span className="grid size-14 place-items-center rounded-2xl bg-ocean-tint text-ocean">
          <Icon className="size-7" aria-hidden strokeWidth={1.75} />
        </span>
      )}
      <h3 className="mt-4 text-lg font-bold text-navy">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-slate">{message}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </motion.div>
  )
}

/** ErrorState — something failed to load. Plain message + Retry. The rest of the page stays usable. */
export function ErrorState({ title = 'Couldn’t load this', message = 'Check your connection and try again.', onRetry, retrying, className }) {
  return (
    <div role="alert" className={cn(card, 'flex flex-col items-center px-6 py-10 text-center', className)}>
      <span className="grid size-14 place-items-center rounded-2xl bg-danger-tint text-red-700">
        <WifiOff className="size-7" aria-hidden strokeWidth={1.75} />
      </span>
      <h3 className="mt-4 text-lg font-bold text-navy">{title}</h3>
      <p className="mt-1 max-w-sm text-slate">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} disabled={retrying} className={cn(btn.outline, size.sm, 'mt-5')}>
          <RefreshCw className={cn('size-4', retrying && 'animate-spin')} aria-hidden />
          {retrying ? 'Retrying…' : 'Try again'}
        </button>
      )}
    </div>
  )
}

/**
 * Renders the right state for a TanStack Query result:
 *   <QueryState query={q} skeleton={<ListSkeleton/>} empty={...} isEmpty={(d) => !d.results.length}>
 *     {(data) => <List data={data} />}
 *   </QueryState>
 */
export function QueryState({ query, skeleton, empty, isEmpty, errorTitle, children }) {
  if (query.isPending) return skeleton
  if (query.isError && !query.data)
    return <ErrorState title={errorTitle} onRetry={() => query.refetch()} retrying={query.isFetching} />
  if (isEmpty?.(query.data)) return empty
  return children(query.data)
}
