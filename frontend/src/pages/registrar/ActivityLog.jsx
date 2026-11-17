import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Activity, CheckSquare, FileSearch, KeyRound, UserPlus } from 'lucide-react'
import { fetchActivity } from '@/api/clearance'
import { FilterChips, Pagination, SearchBar, Toolbar } from '@/components/common/Controls'
import { LiveIndicator, Page, PageHeader } from '@/components/common/Page'
import { ListSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { live } from '@/hooks/useData'
import { useUrlState } from '@/hooks/useUrlState'
import { formatDateTime, timeAgo } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/** Read-only audit trail: WHO did WHAT and WHEN (status changes, checklist ticks, roster edits, account links). */
const KINDS = [
  { value: '', label: 'Everything' },
  { value: 'requests', label: 'Requests' },
  { value: 'students', label: 'Students' },
  { value: 'accounts', label: 'Accounts' },
]

function iconFor(action) {
  if (action.startsWith('ITEM_')) return CheckSquare
  if (action.startsWith('STUDENT')) return UserPlus
  if (['ACCOUNT_ACTIVATED', 'PASSWORD_RESET', 'LINK_SENT'].includes(action)) return KeyRound
  return Activity
}

export default function ActivityLog() {
  const [state, setState] = useUrlState({ q: '', kind: '', page: 1 })
  const query = useQuery({ queryKey: ['activity', state], queryFn: () => fetchActivity(state), placeholderData: keepPreviousData, ...live })
  const rows = query.data?.results ?? []
  const filtered = Boolean(state.q || state.kind)

  return (
    <Page width="form">
      <PageHeader eyebrow="System" title="Activity log" description="Every change, who made it, and when. Kept for accountability." />

      <div className="space-y-3">
        <Toolbar>
          <SearchBar value={state.q} onChange={(q) => setState({ q })} placeholder="Search by name, Student ID or CT- reference" />
        </Toolbar>
        <FilterChips layoutId="activity-chip" options={KINDS} value={state.kind} onChange={(kind) => setState({ kind })} />
      </div>

      {query.isPending ? (
        <ListSkeleton count={6} />
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load the activity log" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={FileSearch}
            title="No matching activity"
            message="Try another filter or clear the search."
            action={
              <button type="button" className={btn.outline} onClick={() => setState({ q: '', kind: '' })}>
                Clear filters
              </button>
            }
          />
        ) : (
          <EmptyState icon={Activity} title="No activity yet" message="Actions on requests and students will be recorded here." />
        )
      ) : (
        <>
          <motion.ol variants={stagger(0.03)} initial="hidden" animate="show" className={cn(card, 'divide-y divide-line')}>
            {rows.map((a) => {
              const Icon = iconFor(a.action)
              return (
                <motion.li key={a.id} variants={fadeUp} className="flex gap-3 p-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    {a.request ? (
                      <Link to={`/registrar/requests/${a.request}`} className="font-medium text-ink hover:text-ocean hover:underline">
                        {a.summary}
                      </Link>
                    ) : (
                      <p className="font-medium text-ink">{a.summary}</p>
                    )}
                    <p className="mt-0.5 text-sm text-slate">
                      {a.actor_name}
                      {a.actor_role === 'REGISTRAR' ? ' (Registrar)' : a.actor_role === 'STUDENT' ? ' (Student)' : ''} ·{' '}
                      <time dateTime={a.created_at} title={formatDateTime(a.created_at)}>
                        {timeAgo(a.created_at)}
                      </time>
                    </p>
                  </div>
                </motion.li>
              )
            })}
          </motion.ol>
          <Pagination page={state.page} count={query.data.count} onChange={(page) => setState({ page })} noun="entries" />
        </>
      )}
      <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />
    </Page>
  )
}
