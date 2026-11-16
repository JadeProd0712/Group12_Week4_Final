import Skeleton, { ListSkeleton } from '@/components/common/Skeleton'

/** Shown for a moment while a page's code is downloaded (routes are lazy-loaded). */
export default function PageFallback() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pt-6 sm:px-6" role="status">
      <span className="sr-only">Loading page…</span>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <ListSkeleton count={3} />
    </div>
  )
}
