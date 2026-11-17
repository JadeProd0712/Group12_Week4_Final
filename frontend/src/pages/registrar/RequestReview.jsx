import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BadgeCheck,
  Ban,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Inbox,
  ListChecks,
  PackageCheck,
  Printer,
  RotateCcw,
  TriangleAlert,
  UserRound,
} from 'lucide-react'
import { fetchRequest, transitionRequest, updateItem } from '@/api/clearance'
import { Avatar } from '@/components/common/Brand'
import { TextArea, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { ConfirmDialog, Sheet } from '@/components/common/Overlay'
import { LiveIndicator, Page, PageHeader, ProgressBar, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import StatusTracker from '@/components/common/StatusTracker'
import PrintableSlip from '@/components/requests/PrintableSlip'
import { Checklist, DetailList, HistoryTimeline, RequestDocumentsList, answerRows } from '@/components/requests/RequestParts'
import { TONE, statusMeta } from '@/config/status'
import { live } from '@/hooks/useData'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { formatDateTime, formatLongDate, formatMoney, todayISO } from '@/lib/format'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Registrar review page. What the registrar can do depends on the status (the server enforces it too):
 *
 *   SUBMITTED        → Receive documents (student brought the signed form)   · Reject
 *   UNDER_REVIEW     → tick each checklist item → Approve · Return for revision · Reject
 *   APPROVED         → Mark ready for claim (claim date, OR#, amount)
 *   READY_FOR_CLAIM  → Mark as claimed
 *   NEEDS_REVISION   → waiting for the student to resubmit (nothing to do)
 *   CLAIMED / REJECTED / CANCELLED → final (read-only)
 *
 * Every action sends `expected_status`. If someone else already changed the request
 * (or the button was double-clicked), the server answers 409 and we reload.
 */

const SUCCESS = {
  receive: ['Documents received', 'The request is now Under Review. Tick each item as you check it.'],
  approve: ['Request approved', 'Next: prepare the document, then mark it ready for claim.'],
  return: ['Returned for revision', 'The student was notified with your reason.'],
  reject: ['Request rejected', 'The student was notified with your reason.'],
  ready: ['Marked ready for claim', 'The student was notified of the claim date.'],
  claim: ['Marked as claimed', 'The request moved to History.'],
}

export default function RequestReview() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const back = params.get('from') === 'history' ? '/registrar/history' : '/registrar/requests'
  const queryClient = useQueryClient()
  const toast = useToast()
  const query = useQuery({ queryKey: ['registrar-request', id], queryFn: () => fetchRequest(id), ...live })
  const [dialog, setDialog] = useState(null) // receive | approve | return | reject | ready | claim
  const [pendingItem, setPendingItem] = useState(null)

  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ['registrar-requests'] })
    queryClient.invalidateQueries({ queryKey: ['registrar-dashboard'] })
  }

  const transition = useMutation({
    mutationFn: (body) => transitionRequest(id, { ...body, expected_status: query.data.status }),
    onSuccess: (data, body) => {
      queryClient.setQueryData(['registrar-request', id], data)
      refreshLists()
      setDialog(null)
      const [title, message] = SUCCESS[body.action]
      toast.success({ key: `transition-${id}`, title, message })
    },
    onError: (error) => {
      if (error?.response?.status === 409) {
        query.refetch() // someone (or a double-click) already changed it: show the latest
        setDialog(null)
      }
      toast.error({ key: `transition-${id}`, title: 'Couldn’t update the request', message: describeError(error) })
    },
  })

  const toggle = useMutation({
    mutationFn: ({ item, checked }) => updateItem(id, item.id, { is_complete: checked }),
    onMutate: ({ item }) => setPendingItem(item.id),
    onSuccess: (updated) => {
      // put the updated item into the cached request so the progress bar moves at once
      queryClient.setQueryData(['registrar-request', id], (old) => {
        if (!old) return old
        const items = old.items.map((i) => (i.id === updated.id ? updated : i))
        return {
          ...old,
          items,
          items_done: items.filter((i) => i.is_complete).length,
          required_done: items.filter((i) => i.required && i.is_complete).length,
        }
      })
    },
    onError: (error) => {
      toast.error({ key: `item-${id}`, title: 'Couldn’t update the checklist', message: describeError(error) })
      query.refetch()
    },
    onSettled: () => setPendingItem(null),
  })

  if (query.isPending) {
    return (
      <Page>
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-96 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </Page>
    )
  }
  if (query.isError && !query.data) {
    const notFound = query.error?.response?.status === 404
    return (
      <Page>
        <PageHeader back={back} title="Request" />
        <ErrorState
          title={notFound ? 'Request not found' : 'Couldn’t load this request'}
          message={notFound ? 'The link may be wrong.' : undefined}
          onRetry={notFound ? undefined : () => query.refetch()}
        />
      </Page>
    )
  }

  const r = query.data
  const meta = statusMeta(r.status)
  const s = r.student
  const reviewing = r.status === 'UNDER_REVIEW'
  const missing = r.required_total - r.required_done
  const run = (body) => {
    if (transition.isPending) return // double-tap guard (buttons are disabled too)
    transition.mutate(body)
  }

  return (
    <>
      <Page className="print:hidden">
        <PageHeader back={back} eyebrow={r.reference} title={r.request_type_label} description={`${r.category_label} · submitted ${formatDateTime(r.created_at)}`}>
          <StatusBadge status={r.status} size="lg" className="mt-3" />
        </PageHeader>

        <NextStepBanner r={r} meta={meta} missing={missing} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <SectionCard
              title="Checklist"
              description={reviewing ? 'Tick each item after you check it on the paper form.' : 'Signatures and documents on the form'}
              icon={ClipboardCheck}
            >
              <ProgressBar value={r.items_done} total={r.items_total} label="Verified" />
              <div className="mt-3">
                <Checklist items={r.items} editable={reviewing} pendingId={pendingItem} onToggle={(item, checked) => !toggle.isPending && toggle.mutate({ item, checked })} />
              </div>
              {r.status === 'SUBMITTED' && (
                <p className="mt-3 rounded-xl bg-ocean-tint p-3 text-sm text-navy">Press “Receive documents” when the student hands in the signed form. Then you can tick the items.</p>
              )}
            </SectionCard>

            <SectionCard title={r.documents.length > 1 ? `Documents (${r.documents.length})` : 'Document'} icon={FileText}>
              <RequestDocumentsList documents={r.documents} />
            </SectionCard>
            <SectionCard title="Student's answers" description={`As submitted${r.documents[0]?.version ? ` · form version ${r.documents.map((d) => d.version).join(', ')}` : ''}`} icon={ListChecks}>
              <DetailList rows={[...answerRows(r), { label: 'Note', value: r.student_note, wide: true }]} />
            </SectionCard>

            {(r.claim_date || r.or_number || r.amount) && (
              <SectionCard title="Claim details" icon={CalendarCheck2} description="Registrar only">
                <DetailList
                  rows={[
                    { label: 'Claim date', value: r.claim_date ? formatLongDate(r.claim_date) : null },
                    { label: 'OR number', value: r.or_number },
                    { label: 'Amount', value: r.amount ? formatMoney(r.amount) : null },
                  ]}
                />
              </SectionCard>
            )}
          </div>

          <div className="space-y-5">
            <SectionCard title="Student" icon={UserRound}>
              <div className="flex items-center gap-3">
                <Avatar name={s.full_name} />
                <div className="min-w-0">
                  <p className="truncate font-bold text-navy">{s.full_name}</p>
                  <p className="truncate text-sm text-slate">Student · {s.student_id}</p>
                </div>
              </div>
              <div className="mt-4">
                <DetailList rows={[{ label: 'Program', value: s.program, wide: true }, { label: 'Email', value: s.email, wide: true }]} />
              </div>
              <Link to={`/registrar/students/${s.id}`} className="mt-3 inline-flex h-10 items-center text-sm font-semibold text-ocean hover:underline">
                View student record
              </Link>
            </SectionCard>
            <SectionCard title="Progress" description={meta.label}>
              <StatusTracker status={r.status} history={r.history} vertical />
            </SectionCard>
            <SectionCard title="History" icon={History}>
              <HistoryTimeline history={r.history} />
            </SectionCard>
          </div>
        </div>

        <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />

        <ActionBar r={r} missing={missing} onOpen={setDialog} />
      </Page>

      <PrintableSlip request={r} />

      {/* --- Confirmations and reason / claim sheets --- */}
      <ConfirmDialog
        open={dialog === 'receive'}
        onClose={() => setDialog(null)}
        onConfirm={() => run({ action: 'receive' })}
        loading={transition.isPending}
        icon={Inbox}
        title={`Receive documents for ${r.reference}?`}
        description={`Confirm that ${s.full_name} handed in the signed form. The request moves to Under Review.`}
        confirmLabel="Receive documents"
        loadingText="Receiving…"
      />
      <ConfirmDialog
        open={dialog === 'approve'}
        onClose={() => setDialog(null)}
        onConfirm={() => run({ action: 'approve' })}
        loading={transition.isPending}
        icon={CheckCircle2}
        title={`Approve ${r.reference}?`}
        description="All required items are verified. The student will be told their document is being prepared."
        confirmLabel="Approve"
        loadingText="Approving…"
      />
      <ConfirmDialog
        open={dialog === 'claim'}
        onClose={() => setDialog(null)}
        onConfirm={() => run({ action: 'claim' })}
        loading={transition.isPending}
        icon={BadgeCheck}
        title={`Mark ${r.reference} as claimed?`}
        description={`Confirm that ${s.full_name} received the document. This is final and moves the request to History.`}
        confirmLabel="Mark as claimed"
        loadingText="Saving…"
      />
      <ReasonSheet
        open={dialog === 'return' || dialog === 'reject'}
        kind={dialog}
        reference={r.reference}
        studentName={s.full_name}
        loading={transition.isPending}
        onClose={() => !transition.isPending && setDialog(null)}
        onSubmit={(reason) => run({ action: dialog, reason })}
      />
      <ReadySheet open={dialog === 'ready'} loading={transition.isPending} onClose={() => !transition.isPending && setDialog(null)} onSubmit={(fields) => run({ action: 'ready', ...fields })} error={transition.error} />
    </>
  )
}

/** One sentence that tells the registrar what to do now. */
function NextStepBanner({ r, meta, missing }) {
  const text = {
    SUBMITTED: 'Waiting for the student to bring the signed form. When they do, press “Receive documents”.',
    UNDER_REVIEW: missing > 0 ? `Check the paper form and tick each item. ${missing} required item(s) left.` : 'Every required item is verified. You can approve this request.',
    NEEDS_REVISION: 'Returned to the student. It comes back to the queue when they resubmit.',
    APPROVED: 'Prepare the document, then mark it ready for claim with the claim date.',
    READY_FOR_CLAIM: `Waiting for the student to claim it${r.claim_date ? ` (on or after ${formatLongDate(r.claim_date)})` : ''}.`,
    CLAIMED: 'Finished. The student claimed the document.',
    REJECTED: 'Finished. This request was rejected.',
    CANCELLED: 'Finished. The student cancelled this request.',
  }[r.status]
  const Icon = meta.icon
  return (
    <div className={cn('flex gap-3 rounded-2xl p-4', TONE[meta.tone]?.soft)} role="status">
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        <p className="font-semibold">{text}</p>
        {['NEEDS_REVISION', 'REJECTED'].includes(r.status) && r.decision_reason && <p className="mt-1">Reason given: “{r.decision_reason}”</p>}
      </div>
    </div>
  )
}

/** Sticky action bar (above the bottom nav on phones). One gold primary action per status. */
function ActionBar({ r, missing, onOpen }) {
  const primary = {
    SUBMITTED: { action: 'receive', label: 'Receive documents', icon: Inbox },
    UNDER_REVIEW: { action: 'approve', label: 'Approve', icon: CheckCircle2 },
    APPROVED: { action: 'ready', label: 'Mark ready for claim', icon: PackageCheck },
    READY_FOR_CLAIM: { action: 'claim', label: 'Mark as claimed', icon: BadgeCheck },
  }[r.status]
  const canReturn = r.status === 'UNDER_REVIEW'
  const canReject = ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status)
  const approveBlocked = r.status === 'UNDER_REVIEW' && missing > 0

  return (
    <div className={cn(card, 'sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center gap-2 p-3 md:bottom-4')}>
      {primary && (
        <button
          type="button"
          className={cn(btn.gold, 'flex-1 sm:flex-none')}
          onClick={() => onOpen(primary.action)}
          disabled={approveBlocked}
          title={approveBlocked ? `Tick the ${missing} remaining required item(s) first` : undefined}
        >
          <primary.icon className="size-4" aria-hidden /> {primary.label}
        </button>
      )}
      {canReturn && (
        <button type="button" className={cn(btn.outline, 'flex-1 sm:flex-none')} onClick={() => onOpen('return')}>
          <RotateCcw className="size-4" aria-hidden /> Return for revision
        </button>
      )}
      <button type="button" className={cn(btn.ghost, 'flex-1 sm:flex-none')} onClick={() => window.print()}>
        <Printer className="size-4" aria-hidden /> Print
      </button>
      {canReject && (
        <button type="button" className={cn(btn.dangerOutline, 'flex-1 sm:ml-auto sm:flex-none')} onClick={() => onOpen('reject')}>
          <Ban className="size-4" aria-hidden /> Reject
        </button>
      )}
      {approveBlocked && <p className="w-full text-sm text-slate">Approve unlocks when all {r.required_total} required items are ticked.</p>}
    </div>
  )
}

const REASON_COPY = {
  return: {
    title: 'Return for revision',
    description: 'The student fixes what you describe, then resubmits. Be specific.',
    label: 'What needs to be fixed?',
    hint: 'Example: “Librarian signature is missing.”',
    button: 'Return to student',
    loading: 'Returning…',
    icon: RotateCcw,
  },
  reject: {
    title: 'Reject request',
    description: 'Rejecting is final. The student must start a new request.',
    label: 'Reason for rejection',
    hint: 'Example: “Not enrolled this semester.”',
    button: 'Reject request',
    loading: 'Rejecting…',
    icon: TriangleAlert,
  },
}

function ReasonSheet({ open, kind, reference, studentName, loading, onClose, onSubmit }) {
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setReason('')
      setTouched(false)
    }
  }
  const copy = REASON_COPY[kind ?? 'return'] ?? REASON_COPY.return
  const error = touched && reason.trim().length < 5 ? 'Write at least 5 characters so the student understands.' : undefined
  const submit = () => {
    setTouched(true)
    if (reason.trim().length >= 5) onSubmit(reason.trim())
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissible={!loading}
      icon={copy.icon}
      title={copy.title}
      description={`${reference} · ${studentName}. ${copy.description}`}
      footer={
        <LoadingButton variant={kind === 'reject' ? 'danger' : 'gold'} className="w-full" loading={loading} loadingText={copy.loading} onClick={submit}>
          {copy.button}
        </LoadingButton>
      }
    >
      <TextArea
        id="decision-reason"
        label={copy.label}
        required
        maxLength={1000}
        rows={4}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onBlur={() => setTouched(true)}
        hint={copy.hint}
        error={error}
        data-autofocus
      />
    </Sheet>
  )
}

function ReadySheet({ open, loading, onClose, onSubmit, error }) {
  const [form, setForm] = useState({ claim_date: '', or_number: '', amount: '' })
  const [touched, setTouched] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setForm({ claim_date: todayISO(), or_number: '', amount: '' })
      setTouched(false)
    }
  }
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const serverField = (name) => {
    const v = error?.response?.data?.[name]
    return Array.isArray(v) ? v[0] : undefined
  }
  const errors = {
    claim_date: touched && !form.claim_date ? 'Choose the claim date.' : touched && form.claim_date < todayISO() ? 'The claim date can’t be in the past.' : serverField('claim_date'),
    amount: touched && form.amount !== '' && (Number.isNaN(Number(form.amount)) || Number(form.amount) < 0) ? 'Enter a valid amount, e.g. 150.00' : serverField('amount'),
  }
  const submit = () => {
    setTouched(true)
    if (!form.claim_date || form.claim_date < todayISO()) return
    if (form.amount !== '' && (Number.isNaN(Number(form.amount)) || Number(form.amount) < 0)) return
    onSubmit({ claim_date: form.claim_date, or_number: form.or_number.trim(), amount: form.amount === '' ? null : Number(form.amount).toFixed(2) })
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissible={!loading}
      icon={PackageCheck}
      title="Mark ready for claim"
      description="The student is notified with the claim date."
      footer={
        <LoadingButton className="w-full" icon={PackageCheck} loading={loading} loadingText="Saving…" onClick={submit}>
          Mark ready for claim
        </LoadingButton>
      }
    >
      <div className="space-y-5">
        <TextField id="claim-date" type="date" label="Claim date" required min={todayISO()} value={form.claim_date} onChange={set('claim_date')} error={errors.claim_date} hint="The student can claim on or after this day." />
        <TextField id="or-number" label="OR number" optional maxLength={40} value={form.or_number} onChange={set('or_number')} hint="Official receipt number, if paid." />
        <TextField id="amount" label="Amount (₱)" optional inputMode="decimal" value={form.amount} onChange={set('amount')} error={errors.amount} placeholder="0.00" />
      </div>
    </Sheet>
  )
}
