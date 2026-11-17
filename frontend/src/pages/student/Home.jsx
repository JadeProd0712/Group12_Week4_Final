import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { ArrowRight, FilePlus2, FileText, History, Lightbulb, PackageCheck, PenLine } from 'lucide-react'
import { fetchStudentSummary } from '@/api/clearance'
import { LiveIndicator, Page, ProgressBar, SectionCard, StatGrid, SummaryStat } from '@/components/common/Page'
import Skeleton, { StatsSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import StatusTracker from '@/components/common/StatusTracker'
import { RequestCardList, RequestTypeIcon } from '@/components/requests/RequestParts'
import { TONE, statusMeta } from '@/config/status'
import { live } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { formatLongDate } from '@/lib/format'
import { fadeUp } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** Student Home: greeting, current request tracker, "What do I do next?", stats, other open requests. */
export default function StudentHome() {
  const { user } = useAuth()
  const query = useQuery({ queryKey: ['student-summary'], queryFn: fetchStudentSummary, ...live })
  const data = query.data

  return (
    <Page>
      {/* Greeting banner — the only gradient allowed: subtle navy → ocean */}
      <motion.section
        variants={fadeUp}
        initial="hidden"
        animate="show"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy to-ocean p-5 text-white sm:p-7"
      >
        <span aria-hidden className="absolute -top-16 -right-16 size-56 rounded-full border border-white/10" />
        <span aria-hidden className="absolute -right-6 -bottom-20 size-44 rounded-full border border-white/10" />
        <p className="relative text-sm font-medium text-white/80">{greeting()},</p>
        <h1 className="relative mt-0.5 truncate text-2xl font-extrabold sm:text-3xl">{user.first_name?.trim() || 'Student'}</h1>
        {!user.has_name && (
          <Link to="/student/profile" className="relative mt-1 inline-flex text-sm font-semibold text-gold underline-offset-2 hover:underline">
            Add your name
          </Link>
        )}
        <p className="relative mt-1 text-white/85">
          {user.student_id}{user.program ? ` · ${user.program}` : ''}
        </p>
        <div className="relative mt-4 flex flex-wrap gap-2">
          <Link to="/student/new" className={cn(btn.gold, 'h-11 px-5 text-sm')}>
            <FilePlus2 className="size-4" aria-hidden /> New request
          </Link>
          <Link to="/student/requests" className={cn(btn.outlineLight, 'h-11 px-5 text-sm')}>
            My requests
          </Link>
        </div>
      </motion.section>

      {query.isPending ? (
        <>
          <Skeleton className="h-64 w-full rounded-2xl" />
          <StatsSkeleton count={3} />
        </>
      ) : query.isError && !data ? (
        <ErrorState title="Couldn’t load your dashboard" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : (
        <>
          {data.current ? (
            <CurrentRequest request={data.current} />
          ) : (
            <EmptyState
              icon={FileText}
              title="No open requests"
              message="Start an Application for Graduation or a Document Request. We’ll show its status here, live."
              action={
                <Link to="/student/new" className={btn.gold}>
                  <FilePlus2 className="size-4" aria-hidden /> New request
                </Link>
              }
            />
          )}

          <StatGrid className="lg:grid-cols-3">
            <SummaryStat icon={FileText} label="Open requests" value={data.active_count} tone="ocean" to="/student/requests" />
            <SummaryStat icon={PackageCheck} label="Ready for claim" value={data.ready_count} tone="green" to="/student/claims" />
            <SummaryStat icon={History} label="Finished" value={data.history_count} tone="navy" to="/student/requests?scope=history" />
          </StatGrid>

          {data.active.length > 1 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-navy">Your other open requests</h2>
              <RequestCardList
                requests={data.active.filter((r) => r.id !== data.current?.id)}
                linkFor={(r) => `/student/requests/${r.id}`}
              />
            </section>
          )}

          <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />
        </>
      )}
    </Page>
  )
}

function CurrentRequest({ request: r }) {
  const meta = statusMeta(r.status)
  const NextIcon = meta.icon
  const pending = r.items.filter((i) => i.required && !i.is_complete)
  return (
    <>
      <motion.section variants={fadeUp} initial="hidden" animate="show" className={cn(card, 'p-4 sm:p-5')}>
        <div className="flex items-start gap-3">
          <RequestTypeIcon icon={r.icon} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold tracking-[0.14em] text-ocean uppercase">Current request</p>
            <h2 className="truncate text-lg font-bold text-navy">{r.request_type_label}</h2>
            <p className="text-sm text-slate">{r.reference}</p>
          </div>
          <StatusBadge status={r.status} size="lg" className="hidden sm:inline-flex" />
        </div>
        <StatusBadge status={r.status} className="mt-3 sm:hidden" />
        <StatusTracker status={r.status} history={r.history} className="mt-5" />
        {r.items_total > 0 && <ProgressBar className="mt-5" value={r.items_done} total={r.items_total} label="Requirements verified" />}
        <Link to={`/student/requests/${r.id}`} className="mt-4 inline-flex h-11 items-center gap-1.5 font-semibold text-ocean hover:underline">
          View details <ArrowRight className="size-4" aria-hidden />
        </Link>
      </motion.section>

      {/* What do I do next? */}
      <SectionCard title="What do I do next?" icon={Lightbulb}>
        <div className={cn('flex gap-3 rounded-2xl p-4', TONE[meta.tone]?.soft)}>
          <NextIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{meta.next}</p>
            {r.status === 'NEEDS_REVISION' && r.decision_reason && <p className="mt-1">Reason: “{r.decision_reason}”</p>}
            {r.status === 'READY_FOR_CLAIM' && r.claim_date && <p className="mt-1">Claim on or after {formatLongDate(r.claim_date)}.</p>}
          </div>
        </div>
        {r.status === 'SUBMITTED' && pending.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-semibold text-ink">Get these on your form:</p>
            <ul className="mt-2 space-y-1.5">
              {pending.map((i) => (
                <li key={i.id} className="flex items-center gap-2 text-sm text-slate">
                  <PenLine className="size-4 text-ocean" aria-hidden /> {i.label}
                  {i.issued_by && <span className="text-xs">({i.issued_by})</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionCard>
    </>
  )
}
