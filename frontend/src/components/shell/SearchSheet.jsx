import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, ScanSearch, UserSearch } from 'lucide-react'
import { quickSearch } from '@/api/clearance'
import { SearchBar } from '@/components/common/Controls'
import { Sheet } from '@/components/common/Overlay'
import Skeleton from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import { Avatar } from '@/components/common/Brand'
import { CATEGORIES } from '@/config/status'
import { formatDate } from '@/lib/format'

/**
 * Registrar's center button: find a student at the counter by name or Student ID,
 * see their requests and jump straight to the review page.
 */
export default function SearchSheet({ open, onClose }) {
  const [q, setQ] = useState('')
  const enabled = q.trim().length >= 2
  const query = useQuery({ queryKey: ['quick-search', q], queryFn: () => quickSearch(q), enabled, placeholderData: (prev) => prev })
  const students = query.data?.students ?? []

  return (
    <Sheet open={open} onClose={onClose} icon={ScanSearch} title="Find a student" description="Search by name, Student ID or email." wide>
      <SearchBar value={q} onChange={setQ} placeholder="e.g. 023A-99999 or Dela Cruz" autoFocus className="sticky top-0 z-10" />
      <div className="mt-4">
        {!enabled ? (
          <EmptyState compact icon={UserSearch} title="Who’s at the counter?" message="Type at least 2 characters to search the roster." />
        ) : query.isPending ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState onRetry={() => query.refetch()} />
        ) : students.length === 0 ? (
          <EmptyState compact icon={UserSearch} title="No student found" message="Check the spelling or the Student ID format, e.g. 023A-10624." />
        ) : (
          <ul className="space-y-3">
            {students.map((s) => (
              <li key={s.id} className="rounded-2xl border border-line p-3">
                <div className="flex items-center gap-3">
                  <Avatar name={s.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-navy">{s.full_name}</p>
                    <p className="truncate text-sm text-slate">
                      {s.student_id} · {CATEGORIES[s.category] ?? '—'} · {s.program}
                    </p>
                  </div>
                  <StatusBadge account={s.account_status} />
                </div>
                {s.requests.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {s.requests.map((r) => (
                      <li key={r.id}>
                        <Link
                          to={`/registrar/requests/${r.id}`}
                          onClick={onClose}
                          className="flex min-h-12 items-center gap-3 rounded-xl bg-surface px-3 py-2 hover:bg-accent"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-navy">{r.request_type_label}</span>
                            <span className="block text-xs text-slate">
                              {r.reference} · {formatDate(r.created_at)}
                            </span>
                          </span>
                          <StatusBadge status={r.status} />
                          <ChevronRight className="size-4 text-slate" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate">No requests yet.</p>
                )}
                <Link to={`/registrar/students/${s.id}`} onClick={onClose} className="mt-2 inline-flex h-10 items-center text-sm font-semibold text-ocean hover:underline">
                  View student record
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  )
}
