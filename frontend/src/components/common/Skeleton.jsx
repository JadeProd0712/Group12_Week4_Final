import { cn } from '@/lib/utils'
import { card } from '@/lib/styles'

/**
 * Skeleton loading (gray shapes that look like the real content, with a soft shimmer).
 * We use skeletons for every loading screen; spinners appear only inside buttons.
 */
export default function Skeleton({ className }) {
  return <span aria-hidden className={cn('skeleton block rounded-lg', className)} />
}

/** A card-shaped skeleton matching ListCard/RequestCard. */
export function CardSkeleton({ className }) {
  return (
    <div className={cn(card, 'p-4', className)} aria-hidden>
      <div className="flex items-start gap-3">
        <Skeleton className="size-11 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-4 h-2 w-full rounded-full" />
    </div>
  )
}

/** A list of card skeletons + a screen-reader message. */
export function ListSkeleton({ count = 4, className }) {
  return (
    <div role="status" className={cn('space-y-3', className)}>
      <span className="sr-only">Loading…</span>
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}

/** Table skeleton for desktop lists. */
export function TableSkeleton({ rows = 6, columns = 5 }) {
  return (
    <div role="status" className={cn(card, 'overflow-hidden')}>
      <span className="sr-only">Loading…</span>
      <div className="flex gap-6 border-b border-line bg-surface px-5 py-3.5">
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={i} className="h-3.5 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-line px-5 py-4 last:border-0">
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} className={cn('h-4 flex-1', i === 0 && 'max-w-40')} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Stat strip skeleton */
export function StatsSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn(card, 'p-4')}>
          <Skeleton className="size-10 rounded-xl" />
          <Skeleton className="mt-3 h-6 w-12" />
          <Skeleton className="mt-2 h-3.5 w-20" />
        </div>
      ))}
    </div>
  )
}
