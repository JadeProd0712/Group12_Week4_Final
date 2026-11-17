import { Link, useParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { CheckCircle2, ChevronRight, FileSpreadsheet, FolderClock, Upload, XCircle } from 'lucide-react'
import { fetchImport, fetchImports } from '@/api/clearance'
import { Pagination } from '@/components/common/Controls'
import { Page, PageHeader } from '@/components/common/Page'
import Skeleton, { ListSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { useUrlState } from '@/hooks/useUrlState'
import { formatDateTime } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'
import { ExportRejected, PreviewRows } from './ImportStudents'

/** Every past upload: when, who, how many saved / rejected. Tap one to see its rejected rows. */
export default function ImportHistory() {
  const [state, setState] = useUrlState({ page: 1 })
  const query = useQuery({ queryKey: ['imports', state], queryFn: () => fetchImports(state), placeholderData: keepPreviousData })
  const rows = query.data?.results ?? []

  return (
    <Page width="form">
      <PageHeader
        eyebrow="Students"
        title="Import history"
        description="Past uploads, and the rows that were not saved."
        action={
          <Link to="/registrar/students/import" className={btn.gold}>
            <Upload className="size-4" aria-hidden /> New import
          </Link>
        }
      />
      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load import history" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={FolderClock}
          title="No imports yet"
          message="When you upload a student list, it shows up here with its results."
          action={
            <Link to="/registrar/students/import" className={btn.gold}>
              <Upload className="size-4" aria-hidden /> Import students
            </Link>
          }
        />
      ) : (
        <>
          <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-3">
            {rows.map((b) => (
              <motion.li key={b.id} variants={fadeUp}>
                <Link to={`/registrar/imports/${b.id}`} className={cn(card, 'flex items-center gap-3 p-4 transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.99]')}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
                    <FileSpreadsheet className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-navy">{b.file_name}</span>
                    <span className="block truncate text-sm text-slate">
                      {formatDateTime(b.created_at)}
                      {b.uploaded_by_name && ` · ${b.uploaded_by_name}`}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-2 text-xs font-semibold">
                      <span className="inline-flex items-center gap-1 rounded-full bg-approved/12 px-2 py-0.5 text-green-700">
                        <CheckCircle2 className="size-3.5" aria-hidden /> {b.saved_count} saved
                      </span>
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5', b.rejected_count ? 'bg-rejected/12 text-red-700' : 'bg-surface text-slate')}>
                        <XCircle className="size-3.5" aria-hidden /> {b.rejected_count} rejected
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-slate" aria-hidden />
                </Link>
              </motion.li>
            ))}
          </motion.ul>
          <Pagination page={state.page} count={query.data.count} onChange={(page) => setState({ page })} noun="imports" />
        </>
      )}
    </Page>
  )
}

/** One import: totals + the rejected rows with reasons + CSV export. */
export function ImportDetail() {
  const { id } = useParams()
  const query = useQuery({ queryKey: ['import', id], queryFn: () => fetchImport(id) })
  if (query.isPending) {
    return (
      <Page width="form">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </Page>
    )
  }
  if (query.isError) {
    return (
      <Page width="form">
        <PageHeader back="/registrar/imports" title="Import" />
        <ErrorState title="Couldn’t load this import" onRetry={() => query.refetch()} />
      </Page>
    )
  }
  const b = query.data
  const rows = b.rejected_rows.map((r) => ({ ...r, reasons: r.reasons }))
  return (
    <Page width="form">
      <PageHeader
        back="/registrar/imports"
        eyebrow="Import"
        title={b.file_name}
        description={`${formatDateTime(b.created_at)}${b.uploaded_by_name ? ` · by ${b.uploaded_by_name}` : ''} · ${b.total_rows} rows`}
        action={b.rejected_count > 0 ? <ExportRejected batch={b} /> : null}
      />
      <div className="grid grid-cols-2 gap-3">
        <div className={cn(card, 'p-4')}>
          <p className="flex items-center gap-1.5 text-2xl font-extrabold text-green-700 tabular-nums">
            <CheckCircle2 className="size-5" aria-hidden /> {b.saved_count}
          </p>
          <p className="text-sm font-medium text-slate">Saved</p>
        </div>
        <div className={cn(card, 'p-4')}>
          <p className="flex items-center gap-1.5 text-2xl font-extrabold text-red-700 tabular-nums">
            <XCircle className="size-5" aria-hidden /> {b.rejected_count}
          </p>
          <p className="text-sm font-medium text-slate">Rejected</p>
        </div>
      </div>
      {rows.length ? (
        <PreviewRows rows={rows} fileName="Rejected rows (not saved)" />
      ) : (
        <EmptyState compact icon={CheckCircle2} title="No rejected rows" message="Every row in this file was saved." />
      )}
    </Page>
  )
}
