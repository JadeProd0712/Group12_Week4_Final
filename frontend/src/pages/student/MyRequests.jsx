import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { FilePlus2, FileSearch, FileText } from 'lucide-react'
import { fetchMyRequests } from '@/api/clearance'
import { FilterChips, Pagination, SearchBar, SegmentedControl, Toolbar } from '@/components/common/Controls'
import { LiveIndicator, Page, PageHeader } from '@/components/common/Page'
import { ListSkeleton, TableSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { RequestCardList, RequestTable } from '@/components/requests/RequestParts'
import { live } from '@/hooks/useData'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useUrlState } from '@/hooks/useUrlState'
import { btn } from '@/lib/styles'

const ACTIVE_CHIPS = [
  { value: '', label: 'All open' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'NEEDS_REVISION', label: 'Needs Revision' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'READY_FOR_CLAIM', label: 'Ready for Claim' },
]
const HISTORY_CHIPS = [
  { value: '', label: 'All finished' },
  { value: 'CLAIMED', label: 'Claimed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

export default function MyRequests() {
  const [state, setState] = useUrlState({ scope: 'active', status: '', q: '', page: 1 })
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const query = useQuery({
    queryKey: ['my-requests', state],
    queryFn: () => fetchMyRequests({ ...state, ordering: 'newest' }),
    placeholderData: keepPreviousData,
    ...live,
  })
  const results = query.data?.results ?? []
  const filtered = Boolean(state.q || state.status)

  return (
    <Page>
      <PageHeader
        eyebrow="Clearance"
        title="My"
        highlight="requests"
        description="Track every request you’ve submitted, live."
        action={
          <Link to="/student/new" className={`${btn.gold} hidden md:inline-flex`}>
            <FilePlus2 className="size-4" aria-hidden /> New request
          </Link>
        }
      />

      <SegmentedControl
        label="Show"
        layoutId="req-scope"
        className="max-w-sm"
        value={state.scope}
        onChange={(scope) => setState({ scope, status: '' })}
        options={[
          { value: 'active', label: 'Open' },
          { value: 'history', label: 'History' },
        ]}
      />

      <div className="space-y-3">
        <Toolbar>
          <SearchBar value={state.q} onChange={(q) => setState({ q })} placeholder="Search by reference, e.g. CT-2026-00012" />
        </Toolbar>
        <FilterChips
          layoutId="req-chip"
          options={state.scope === 'history' ? HISTORY_CHIPS : ACTIVE_CHIPS}
          value={state.status}
          onChange={(status) => setState({ status })}
        />
      </div>

      {query.isPending ? (
        isDesktop ? <TableSkeleton columns={4} /> : <ListSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load your requests" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : results.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={FileSearch}
            title="No matching requests"
            message="Try another status or clear your search."
            action={
              <button type="button" className={btn.outline} onClick={() => setState({ q: '', status: '' })}>
                Clear filters
              </button>
            }
          />
        ) : state.scope === 'history' ? (
          <EmptyState icon={FileText} title="No finished requests yet" message="Claimed, rejected and cancelled requests will appear here." />
        ) : (
          <EmptyState
            icon={FileText}
            title="No open requests"
            message="Start an Application for Graduation or a Document Request."
            action={
              <Link to="/student/new" className={btn.gold}>
                <FilePlus2 className="size-4" aria-hidden /> New request
              </Link>
            }
          />
        )
      ) : (
        <>
          {isDesktop ? (
            <RequestTable requests={results} linkFor={(r) => `/student/requests/${r.id}`} />
          ) : (
            <RequestCardList requests={results} linkFor={(r) => `/student/requests/${r.id}`} />
          )}
          <Pagination page={state.page} count={query.data.count} onChange={(page) => setState({ page })} noun="requests" />
        </>
      )}
      <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />
    </Page>
  )
}
