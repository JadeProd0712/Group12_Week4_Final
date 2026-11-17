import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, FileSearch, Inbox, History as HistoryIcon } from 'lucide-react'
import { downloadFile, fetchQueue } from '@/api/clearance'
import { ActiveFilters, FilterButton, FilterChips, Pagination, SearchBar, SortSelect, Toolbar } from '@/components/common/Controls'
import { SelectField, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { Sheet } from '@/components/common/Overlay'
import { LiveIndicator, Page, PageHeader } from '@/components/common/Page'
import { ListSkeleton, TableSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { RequestCardList, RequestTable } from '@/components/requests/RequestParts'
import { CATEGORIES, STATUS } from '@/config/status'
import { live, useOptions } from '@/hooks/useData'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useToast } from '@/hooks/useToast'
import { useUrlState } from '@/hooks/useUrlState'
import { describeError } from '@/lib/errors'
import { formatDate, plural } from '@/lib/format'
import { btn } from '@/lib/styles'

/*
 * One page, two modes (same layout, different data):
 *   scope="active"  → Request queue: open requests, oldest first (first come, first served)
 *   scope="history" → History: Claimed / Rejected / Cancelled, newest first, CSV export
 *
 * Anatomy: header (+ Export) → search + Filters + Sort → status chips → active filter chips
 *          → table (desktop) / cards (phones) → pagination → "Updated just now".
 * Every filter lives in the URL, so Back/refresh keep them.
 */

const CHIPS = {
  active: ['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_REVISION', 'APPROVED', 'READY_FOR_CLAIM'],
  history: ['CLAIMED', 'REJECTED', 'CANCELLED'],
}
const SORTS = {
  active: [
    { value: '', label: 'Oldest first' },
    { value: 'newest', label: 'Newest first' },
    { value: 'updated', label: 'Recently updated' },
    { value: 'name', label: 'Student name' },
  ],
  history: [
    { value: '', label: 'Recently closed' },
    { value: 'newest', label: 'Newest submitted' },
    { value: 'oldest', label: 'Oldest submitted' },
    { value: 'name', label: 'Student name' },
  ],
}
const DEFAULTS = { status: '', q: '', document: '', category: '', date_from: '', date_to: '', ordering: '', page: 1 }

export default function RequestList({ scope = 'active' }) {
  const isHistory = scope === 'history'
  const [state, setState] = useUrlState(DEFAULTS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const toast = useToast()
  const options = useOptions()
  const documentTypes = options.data?.document_types ?? []
  const docName = (id) => documentTypes.find((d) => String(d.id) === String(id))?.name ?? 'Document'

  const query = useQuery({
    queryKey: ['registrar-requests', scope, state],
    queryFn: () => fetchQueue({ ...state, scope }),
    placeholderData: keepPreviousData,
    ...live,
  })
  const results = query.data?.results ?? []

  const advanced = [
    state.document && { key: 'document', label: docName(state.document), onRemove: () => setState({ document: '' }) },
    state.category && { key: 'category', label: CATEGORIES[state.category] ?? state.category, onRemove: () => setState({ category: '' }) },
    state.date_from && { key: 'from', label: `From ${formatDate(`${state.date_from}T00:00:00`)}`, onRemove: () => setState({ date_from: '' }) },
    state.date_to && { key: 'to', label: `Until ${formatDate(`${state.date_to}T00:00:00`)}`, onRemove: () => setState({ date_to: '' }) },
  ].filter(Boolean)
  const filtered = Boolean(state.q || state.status || advanced.length)
  const clearAll = () => setState({ q: '', status: '', document: '', category: '', date_from: '', date_to: '' })

  const onExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      await downloadFile('/registrar/requests/export.csv', { ...state, scope, page: '' }, `cleartrack-${scope}.csv`)
      toast.success({ key: 'export', title: 'CSV downloaded', message: 'Open it in Excel or Google Sheets.' })
    } catch (error) {
      toast.error({ key: 'export', title: 'Couldn’t export', message: describeError(error) })
    } finally {
      setExporting(false)
    }
  }

  const link = (r) => `/registrar/requests/${r.id}`
  const linkTo = isHistory ? (r) => `${link(r)}?from=history` : link

  return (
    <Page>
      <PageHeader
        eyebrow="Requests"
        title={isHistory ? 'History' : 'Request queue'}
        description={
          isHistory ? 'Claimed, rejected and cancelled requests. Search, filter and export.' : 'Open requests, oldest first. Tap one to review it.'
        }
        action={
          <LoadingButton variant={isHistory ? 'gold' : 'outline'} icon={Download} loading={exporting} loadingText="Exporting…" onClick={onExport}>
            Export CSV
          </LoadingButton>
        }
      />

      <div className="space-y-3">
        <Toolbar>
          <SearchBar value={state.q} onChange={(q) => setState({ q })} placeholder="Search name, Student ID or CT- reference" />
          <FilterButton count={advanced.length} onClick={() => setFiltersOpen(true)} />
          <SortSelect value={state.ordering} onChange={(ordering) => setState({ ordering })} options={SORTS[scope]} />
        </Toolbar>
        <FilterChips
          layoutId={`reg-chip-${scope}`}
          value={state.status}
          onChange={(status) => setState({ status })}
          options={[{ value: '', label: isHistory ? 'All finished' : 'All open' }, ...CHIPS[scope].map((code) => ({ value: code, label: STATUS[code].label }))]}
        />
        <ActiveFilters items={advanced} onClear={clearAll} />
      </div>

      {query.isPending ? (
        isDesktop ? <TableSkeleton columns={5} /> : <ListSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load requests" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : results.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={FileSearch}
            title="No matching requests"
            message="Try another status, or clear the search and filters."
            action={
              <button type="button" className={btn.outline} onClick={clearAll}>
                Clear filters
              </button>
            }
          />
        ) : isHistory ? (
          <EmptyState icon={HistoryIcon} title="No finished requests yet" message="Claimed, rejected and cancelled requests will appear here." />
        ) : (
          <EmptyState icon={Inbox} title="The queue is empty" message="You’re all caught up. New requests appear here as soon as students submit them." />
        )
      ) : (
        <>
          <p className="text-sm font-medium text-slate" aria-live="polite">
            {plural(query.data.count, 'request')}
          </p>
          {isDesktop ? (
            <RequestTable
              requests={results}
              linkFor={linkTo}
              showStudent
              dateLabel={isHistory ? 'Closed' : 'Submitted'}
              dateKey={isHistory ? 'closed_at' : 'created_at'}
            />
          ) : (
            <RequestCardList requests={results} linkFor={linkTo} showStudent />
          )}
          <Pagination page={state.page} count={query.data.count} onChange={(page) => setState({ page })} noun="requests" />
        </>
      )}
      <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />

      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} state={state} documentTypes={documentTypes} onApply={(patch) => setState(patch)} />
    </Page>
  )
}

/** Advanced filters: bottom sheet on phones, side drawer on tablet/desktop. Applies on "Show results". */
function FilterSheet({ open, onClose, state, documentTypes, onApply }) {
  // a local draft, so nothing changes until the registrar taps "Show results"
  const [draft, setDraft] = useState(state)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setDraft(state)
  }
  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }))
  const badRange = draft.date_from && draft.date_to && draft.date_from > draft.date_to

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filters"
      description="Narrow the list by document, category and date submitted."
      footer={
        <div className="flex gap-2">
          <button type="button" className={btn.outline} onClick={() => setDraft((d) => ({ ...d, document: '', category: '', date_from: '', date_to: '' }))}>
            Reset
          </button>
          <button
            type="button"
            className={`${btn.gold} flex-1`}
            disabled={badRange}
            onClick={() => {
              onApply({ document: draft.document, category: draft.category, date_from: draft.date_from, date_to: draft.date_to })
              onClose()
            }}
          >
            Show results
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <SelectField
          id="f-document"
          label="Document"
          value={draft.document}
          onChange={set('document')}
          placeholder="All documents"
          options={documentTypes.map((d) => ({ value: String(d.id), label: d.is_active ? d.name : `${d.name} (archived)` }))}
        />
        <SelectField
          id="f-category"
          label="Category"
          value={draft.category}
          onChange={set('category')}
          hint="Graduating or transferring, chosen on each request."
          placeholder="All categories"
          options={Object.entries(CATEGORIES).map(([value, label]) => ({ value, label }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField id="f-from" type="date" label="Submitted from" value={draft.date_from} onChange={set('date_from')} />
          <TextField id="f-to" type="date" label="Until" value={draft.date_to} onChange={set('date_to')} error={badRange ? 'Must be after the start date.' : undefined} />
        </div>
      </div>
    </Sheet>
  )
}
