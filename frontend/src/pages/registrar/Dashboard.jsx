import { Suspense, lazy } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Activity, ArrowRight, CheckCircle2, ClipboardList, Inbox, PackageCheck, RotateCcw, Search, Users } from 'lucide-react'
import { fetchDashboard } from '@/api/clearance'
import { LiveIndicator, Page, SectionCard, StatGrid, SummaryStat } from '@/components/common/Page'
import Skeleton, { StatsSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import { live } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { formatLongDate, timeAgo } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

// The chart library is big, so it downloads only when the dashboard shows the charts.
const AnalyticsPanel = lazy(() => import('@/components/analytics/AnalyticsPanel'))

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/**
 * Registrar home: how much work is waiting, and what needs attention FIRST.
 *   banner (greeting + counts in one line) → 4 stats (tap = filtered queue)
 *   → Needs attention: to receive · ready to decide · to release today → recent activity
 */
export default function Dashboard() {
  const { user } = useAuth()
  const query = useQuery({ queryKey: ['registrar-dashboard'], queryFn: fetchDashboard, ...live })
  const data = query.data
  const c = data?.counts ?? {}

  return (
    <Page>
      <motion.section
        variants={fadeUp}
        initial="hidden"
        animate="show"
        className="relative overflow-hidden rounded-3xl bg-linear-to-br from-navy to-ocean p-5 text-white sm:p-7"
      >
        <span aria-hidden className="absolute -top-16 -right-16 size-56 rounded-full border border-white/10" />
        <span aria-hidden className="absolute -right-6 -bottom-20 size-44 rounded-full border border-white/10" />
        <p className="relative text-sm font-medium text-white/85">{greeting()},</p>
        {/* never the raw email: the name, or "Registrar" if the account has no name */}
        <h1 className="relative mt-0.5 truncate text-2xl font-extrabold sm:text-3xl">{user.first_name?.trim() || 'Registrar'}</h1>
        {!user.has_name && (
          <Link to="/registrar/profile" className="relative mt-1 inline-flex text-sm font-semibold text-gold underline-offset-2 hover:underline">
            Add your name
          </Link>
        )}
        <p className="relative mt-1 text-white/90">
          {data ? `${data.active_total} open request${data.active_total === 1 ? '' : 's'} · ${data.claimed_this_month} claimed this month` : 'Registrar’s Office'}
        </p>
        <div className="relative mt-4 flex flex-wrap gap-2">
          <Link to="/registrar/requests" className={cn(btn.gold, 'h-11 px-5 text-sm')}>
            <ClipboardList className="size-4" aria-hidden /> Open the queue
          </Link>
          <Link to="/registrar/students" className={cn(btn.outlineLight, 'h-11 px-5 text-sm')}>
            <Users className="size-4" aria-hidden /> Students
          </Link>
        </div>
      </motion.section>

      {query.isPending ? (
        <>
          <StatsSkeleton count={4} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Skeleton className="h-80 w-full rounded-2xl" />
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        </>
      ) : query.isError && !data ? (
        <ErrorState title="Couldn’t load the dashboard" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : (
        <>
          <StatGrid>
            <SummaryStat icon={Inbox} label="Submitted" hint="Waiting for the form" value={c.SUBMITTED ?? 0} tone="ocean" to="/registrar/requests?status=SUBMITTED" />
            <SummaryStat icon={Search} label="Under Review" hint="Checklist in progress" value={c.UNDER_REVIEW ?? 0} tone="amber" to="/registrar/requests?status=UNDER_REVIEW" />
            <SummaryStat icon={RotateCcw} label="Needs Revision" hint="With the student" value={c.NEEDS_REVISION ?? 0} tone="orange" to="/registrar/requests?status=NEEDS_REVISION" />
            <SummaryStat icon={PackageCheck} label="Ready for Claim" hint="Waiting for pickup" value={c.READY_FOR_CLAIM ?? 0} tone="green" to="/registrar/requests?status=READY_FOR_CLAIM" />
          </StatGrid>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <SectionCard title="Needs attention" description="Oldest first, so nobody waits too long" icon={ClipboardList}>
              <div className="space-y-6">
                <AttentionGroup
                  title="Receive the signed form"
                  icon={Inbox}
                  items={data.needs_attention.to_receive}
                  empty="No new submissions."
                  meta={(r) => `Submitted ${timeAgo(r.created_at)}`}
                />
                <AttentionGroup
                  title="Ready to decide"
                  icon={CheckCircle2}
                  items={data.needs_attention.to_decide}
                  empty="No reviews with every item ticked."
                  meta={(r) => `${r.required_done}/${r.required_total} required items verified`}
                />
                <AttentionGroup
                  title="Release today"
                  icon={PackageCheck}
                  items={data.needs_attention.to_release}
                  empty="Nothing to release today."
                  meta={(r) => `Claim date ${formatLongDate(r.claim_date)}`}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Recent activity"
              icon={Activity}
              action={
                <Link to="/registrar/activity" className="h-10 rounded-full px-3 text-sm leading-10 font-semibold text-ocean hover:bg-accent">
                  See all
                </Link>
              }
            >
              {data.recent_activity.length === 0 ? (
                <EmptyState compact icon={Activity} title="No activity yet" message="Actions on requests and students show up here." />
              ) : (
                <motion.ol variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-4">
                  {data.recent_activity.map((a) => (
                    <motion.li key={a.id} variants={fadeUp} className="flex gap-3">
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-ocean" aria-hidden />
                      <div className="min-w-0">
                        {a.request_id ? (
                          <Link to={`/registrar/requests/${a.request_id}`} className="text-sm font-medium text-ink hover:text-ocean hover:underline">
                            {a.summary}
                          </Link>
                        ) : (
                          <p className="text-sm font-medium text-ink">{a.summary}</p>
                        )}
                        <p className="text-xs text-slate">{timeAgo(a.created_at)}</p>
                      </div>
                    </motion.li>
                  ))}
                </motion.ol>
              )}
            </SectionCard>
          </div>

          <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />
        </>
      )}

      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <AnalyticsPanel />
      </Suspense>
    </Page>
  )
}

function AttentionGroup({ title, icon: Icon, items, empty, meta }) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-bold text-navy">
        <Icon className="size-4 text-ocean" aria-hidden />
        {title}
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-slate tabular-nums">{items.length}</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                to={`/registrar/requests/${r.id}`}
                className="group flex min-h-14 items-center gap-3 rounded-xl border border-line px-3 py-2 transition-[background-color,transform] hover:bg-surface active:scale-[0.99]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-navy">{r.student.full_name}</span>
                  <span className="block truncate text-sm text-slate">
                    {r.reference} · {r.request_type_label} · {meta(r)}
                  </span>
                </span>
                <StatusBadge status={r.status} className="hidden sm:inline-flex" />
                <ArrowRight className="size-4 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
