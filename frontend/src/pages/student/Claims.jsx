import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { BadgeCheck, CalendarCheck2, ChevronRight, IdCard, MapPin, PackageCheck } from 'lucide-react'
import { fetchMyRequests } from '@/api/clearance'
import { LiveIndicator, Page, PageHeader, SectionCard } from '@/components/common/Page'
import { ListSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import { RequestTypeIcon } from '@/components/requests/RequestParts'
import { useSite } from '@/hooks/useSite'
import { live } from '@/hooks/useData'
import { formatDate, formatLongDate, formatMoney } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/** Claims: documents ready to pick up (with claim date + what to bring), then past claims. */
export default function Claims() {
  const site = useSite() // office details from the server (the registrar can edit them)
  const ready = useQuery({ queryKey: ['my-requests', 'ready'], queryFn: () => fetchMyRequests({ status: 'READY_FOR_CLAIM', page_size: 50 }), ...live })
  const claimed = useQuery({ queryKey: ['my-requests', 'claimed'], queryFn: () => fetchMyRequests({ status: 'CLAIMED', page_size: 50 }) })

  return (
    <Page>
      <PageHeader eyebrow="Pick-up" title="Ready to" highlight="claim" description="Documents the Registrar has prepared for you." />

      {ready.isPending ? (
        <ListSkeleton count={2} />
      ) : ready.isError && !ready.data ? (
        <ErrorState onRetry={() => ready.refetch()} />
      ) : ready.data.results.length === 0 ? (
        <EmptyState icon={PackageCheck} title="Nothing to claim yet" message="When the Registrar marks a request ready, it shows up here with the claim date." />
      ) : (
        <motion.ul variants={stagger(0.05)} initial="hidden" animate="show" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {ready.data.results.map((r) => (
            <motion.li key={r.id} variants={fadeUp} className={cn(card, 'overflow-hidden')}>
              <div className="bg-gradient-to-br from-navy to-ocean p-4 text-white">
                <p className="text-sm text-white/80">{r.reference}</p>
                <p className="text-lg font-bold">{r.request_type_label}</p>
                {r.document_labels?.length > 0 && <p className="mt-0.5 text-sm text-white/85">{r.document_labels.join(', ')}</p>}
              </div>
              <ul className="space-y-3 p-4 text-sm">
                <li className="flex gap-3">
                  <CalendarCheck2 className="size-5 shrink-0 text-ocean" aria-hidden />
                  <span>
                    <span className="block font-semibold text-navy">Claim on or after</span>
                    {formatLongDate(r.claim_date)}
                  </span>
                </li>
                <li className="flex gap-3">
                  <MapPin className="size-5 shrink-0 text-ocean" aria-hidden />
                  <span>
                    <span className="block font-semibold text-navy">{site.office}</span>
                    {site.address} · {site.hours}
                  </span>
                </li>
                <li className="flex gap-3">
                  <IdCard className="size-5 shrink-0 text-ocean" aria-hidden />
                  <span>
                    <span className="block font-semibold text-navy">Bring</span>A valid school ID and your reference number.
                  </span>
                </li>
              </ul>
              <Link to={`/student/requests/${r.id}`} className="flex h-12 items-center justify-between border-t border-line px-4 font-semibold text-ocean hover:bg-ocean-tint">
                View request <ChevronRight className="size-4" aria-hidden />
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      )}
      <LiveIndicator updatedAt={ready.dataUpdatedAt} fetching={ready.isFetching} onRefresh={() => ready.refetch()} />

      <SectionCard title="Claimed documents" icon={BadgeCheck} bodyClassName="p-0 sm:p-0">
        {claimed.isPending ? (
          <ListSkeleton count={2} className="p-4" />
        ) : claimed.isError && !claimed.data ? (
          <ErrorState className="m-4" onRetry={() => claimed.refetch()} />
        ) : claimed.data.results.length === 0 ? (
          <EmptyState compact icon={BadgeCheck} title="No claimed documents yet" />
        ) : (
          <ul className="divide-y divide-line">
            {claimed.data.results.map((r) => (
              <li key={r.id}>
                <Link to={`/student/requests/${r.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface sm:px-5">
                  <RequestTypeIcon icon={r.icon} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-navy">{r.request_type_label}</span>
                    <span className="block text-sm text-slate">
                      {r.reference} · claimed {formatDate(r.closed_at)}
                      {r.amount ? ` · ${formatMoney(r.amount)}` : ''}
                    </span>
                  </span>
                  <StatusBadge status="CLAIMED" className="hidden sm:inline-flex" />
                  <ChevronRight className="size-4 text-slate" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </Page>
  )
}
