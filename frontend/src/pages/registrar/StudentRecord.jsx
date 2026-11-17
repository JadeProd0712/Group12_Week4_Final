import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Ban, CheckCircle2, FileText, IdCard, KeyRound, Pencil, Send } from 'lucide-react'
import { fetchQueue, fetchStudent } from '@/api/clearance'
import { Avatar } from '@/components/common/Brand'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import Skeleton, { ListSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import { DetailList, RequestCardList } from '@/components/requests/RequestParts'
import { StudentFormSheet, useStudentActions } from '@/components/students/StudentParts'
import TemporaryPassword from '@/components/students/TemporaryPassword'
import { CATEGORIES } from '@/config/status'
import { formatDateTime } from '@/lib/format'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/** One student: roster details, account status + actions, and every request they made. */
export default function StudentRecord() {
  const { id } = useParams()
  const [editing, setEditing] = useState(false)
  const [tempOpen, setTempOpen] = useState(false)
  const actions = useStudentActions()
  const query = useQuery({ queryKey: ['student', id], queryFn: () => fetchStudent(id) })
  const requests = useQuery({
    queryKey: ['registrar-requests', 'student', id],
    queryFn: () => fetchQueue({ student: id, scope: 'all', ordering: 'newest', page_size: 50 }),
  })

  if (query.isPending) {
    return (
      <Page width="form">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </Page>
    )
  }
  if (query.isError) {
    const notFound = query.error?.response?.status === 404
    return (
      <Page width="form">
        <PageHeader back="/registrar/students" title="Student" />
        <ErrorState title={notFound ? 'Student not found' : 'Couldn’t load this student'} onRetry={notFound ? undefined : () => query.refetch()} />
      </Page>
    )
  }

  const s = query.data
  const disabled = s.account_status === 'DISABLED'
  const list = requests.data?.results ?? []

  return (
    <Page width="form">
      <PageHeader back="/registrar/students" eyebrow="Student record" title={s.full_name} description={`Student · ${s.student_id}`}
        action={
          <button type="button" className={btn.gold} onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden /> Edit
          </button>
        }
      />

      <section className={cn(card, 'flex flex-col gap-4 p-5 sm:flex-row sm:items-center')}>
        <Avatar name={s.full_name} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold text-navy">{s.full_name}</p>
          <p className="truncate text-slate">{s.email}</p>
          <StatusBadge account={s.account_status} size="lg" className="mt-2" />
        </div>
        {/* phones: actions stack full width · larger screens: a right-aligned column */}
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-stretch">
          {!disabled && (
            <button type="button" className={btn.outline} onClick={() => actions.openLink(s)}>
              <Send className="size-4" aria-hidden /> {s.account_status === 'NOT_ACTIVATED' ? 'Send activation link' : 'Send reset link'}
            </button>
          )}
          {s.account_status === 'ACTIVE' && (
            <button type="button" className={btn.outline} onClick={() => setTempOpen(true)}>
              <KeyRound className="size-4" aria-hidden /> New password
            </button>
          )}
          <button type="button" className={disabled ? btn.outline : btn.dangerOutline} onClick={() => actions.openToggle(s)}>
            {disabled ? <CheckCircle2 className="size-4" aria-hidden /> : <Ban className="size-4" aria-hidden />}
            {disabled ? 'Enable account' : 'Disable account'}
          </button>
        </div>
      </section>

      <SectionCard title="Roster details" icon={IdCard}>
        <DetailList
          rows={[
            { label: 'Student ID', value: s.student_id },
            { label: 'Program', value: s.program },
            { label: 'Email', value: s.email, wide: true },
            { label: 'Default category', value: CATEGORIES[s.category] },
            { label: 'Added to ClearTrack', value: formatDateTime(s.date_joined) },
            { label: 'Activated', value: s.activated_at ? formatDateTime(s.activated_at) : 'Not yet' },
            { label: 'Last login', value: s.last_login ? formatDateTime(s.last_login) : 'Never' },
          ]}
        />
        {s.account_status === 'NOT_ACTIVATED' && (
          <p className="mt-4 rounded-xl bg-pending/12 p-3 text-sm text-amber-800">
            This student hasn’t activated yet. They can do it from “Activate your account” on the login page, or you can send the link.
          </p>
        )}
      </SectionCard>

      <SectionCard title="Requests" description="Everything this student has submitted" icon={FileText}>
        {requests.isPending ? (
          <ListSkeleton count={2} />
        ) : requests.isError ? (
          <ErrorState title="Couldn’t load requests" onRetry={() => requests.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState compact icon={FileText} title="No requests yet" message="Requests this student submits will appear here." />
        ) : (
          <RequestCardList requests={list} linkFor={(r) => `/registrar/requests/${r.id}`} />
        )}
      </SectionCard>

      <StudentFormSheet open={editing} student={s} onClose={() => setEditing(false)} />
      <TemporaryPassword open={tempOpen} student={s} onClose={() => setTempOpen(false)} />
      {actions.dialogs}
    </Page>
  )
}
