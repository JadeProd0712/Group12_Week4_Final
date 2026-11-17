import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, CalendarCheck2, ClipboardCheck, FileText, History, ListChecks, Printer, RotateCcw, Send, TriangleAlert } from 'lucide-react'
import { cancelRequest, fetchMyRequest, resubmitRequest } from '@/api/clearance'
import { TextArea } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { ConfirmDialog, Sheet } from '@/components/common/Overlay'
import { LiveIndicator, Page, PageHeader, ProgressBar, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import StatusTracker from '@/components/common/StatusTracker'
import { Checklist, DetailList, HistoryTimeline, RequestDocumentsList, answerRows } from '@/components/requests/RequestParts'
import PrintableSlip from '@/components/requests/PrintableSlip'
import { TONE, statusMeta } from '@/config/status'
import { useSite } from '@/hooks/useSite'
import { live } from '@/hooks/useData'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { formatDateTime, formatLongDate, formatMoney } from '@/lib/format'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

export default function RequestDetail() {
  const site = useSite() // office details from the server (the registrar can edit them)
  const { id } = useParams()
  const queryClient = useQueryClient()
  const toast = useToast()
  const query = useQuery({ queryKey: ['my-request', id], queryFn: () => fetchMyRequest(id), ...live })
  const [dialog, setDialog] = useState(null) // 'cancel' | 'resubmit'
  const [note, setNote] = useState('')

  const refreshAll = (data) => {
    queryClient.setQueryData(['my-request', id], data)
    queryClient.invalidateQueries({ queryKey: ['my-requests'] })
    queryClient.invalidateQueries({ queryKey: ['student-summary'] })
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  const cancel = useMutation({
    mutationFn: () => cancelRequest(id, query.data.status),
    onSuccess: (data) => {
      refreshAll(data)
      setDialog(null)
      toast.success({ title: 'Request cancelled', message: `${data.reference} moved to your history.` })
    },
    onError: (error) => toast.error({ title: 'Couldn’t cancel', message: describeError(error) }),
  })

  const resubmit = useMutation({
    mutationFn: () => resubmitRequest(id, { student_note: note, expected_status: query.data.status }),
    onSuccess: (data) => {
      refreshAll(data)
      setDialog(null)
      setNote('')
      toast.success({ title: 'Resubmitted', message: 'Bring your corrected form to the Registrar’s Office.' })
    },
    onError: (error) => toast.error({ title: 'Couldn’t resubmit', message: describeError(error) }),
  })

  if (query.isPending) {
    return (
      <Page>
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-72 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </Page>
    )
  }
  if (query.isError && !query.data) {
    const notFound = query.error?.response?.status === 404
    return (
      <Page>
        <PageHeader back="/student/requests" title="Request" />
        <ErrorState
          title={notFound ? 'Request not found' : 'Couldn’t load this request'}
          message={notFound ? 'It may have been removed, or the link is wrong.' : undefined}
          onRetry={notFound ? undefined : () => query.refetch()}
        />
      </Page>
    )
  }

  const r = query.data
  const meta = statusMeta(r.status)
  const canCancel = ['SUBMITTED', 'NEEDS_REVISION'].includes(r.status)
  const canResubmit = r.status === 'NEEDS_REVISION'

  return (
    <>
      <Page width="form" className="print:hidden">
        <PageHeader back="/student/requests" eyebrow={r.reference} title={r.request_type_label} description={`${r.category_label} · submitted ${formatDateTime(r.created_at)}`}>
          <StatusBadge status={r.status} size="lg" className="mt-3" />
        </PageHeader>

        {/* Decision / attention banners */}
        {['NEEDS_REVISION', 'REJECTED'].includes(r.status) && r.decision_reason && (
          <div role="alert" className={cn('flex gap-3 rounded-2xl p-4', TONE[meta.tone].soft)}>
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <p className="font-bold">{r.status === 'REJECTED' ? 'Reason for rejection' : 'What the Registrar needs you to fix'}</p>
              <p className="mt-0.5">{r.decision_reason}</p>
            </div>
          </div>
        )}

        {r.status === 'READY_FOR_CLAIM' && (
          <section className="rounded-2xl bg-gradient-to-br from-navy to-ocean p-5 text-white">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-white/15">
                <CalendarCheck2 className="size-6" aria-hidden />
              </span>
              <div>
                <p className="text-sm text-white/80">Ready for claim on or after</p>
                <p className="text-lg font-bold">{formatLongDate(r.claim_date)}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-1 text-sm text-white/90">
              <li>· {site.claimInstructions || 'Bring a valid school ID.'} Your reference number is {r.reference}.</li>
              {r.documents.filter((d) => d.claim_instructions).map((d) => (
                <li key={d.id}>· {d.name}: {d.claim_instructions}</li>
              ))}
              <li>· Go to the {site.office}, {site.hours}.</li>
              {r.amount && <li>· Amount: {formatMoney(r.amount)}{r.or_number && ` (OR# ${r.or_number})`}</li>}
            </ul>
          </section>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <SectionCard title="Checklist" description="Signatures and documents the Registrar verifies" icon={ClipboardCheck}>
              <ProgressBar value={r.items_done} total={r.items_total} label="Verified by the Registrar" />
              <div className="mt-3">
                <Checklist items={r.items} />
              </div>
              {r.status === 'SUBMITTED' && (
                <p className="mt-3 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
                  Signatures are still collected on paper. Print the slip, get each signature, then bring it to the {site.office}.
                </p>
              )}
            </SectionCard>
            <SectionCard title={r.documents.length > 1 ? `Documents (${r.documents.length})` : 'Document'} icon={FileText}>
              <RequestDocumentsList documents={r.documents} />
            </SectionCard>
            <SectionCard title="Your answers" description="As submitted" icon={ListChecks}>
              <DetailList rows={[...answerRows(r), { label: 'Note', value: r.student_note, wide: true }]} />
            </SectionCard>
          </div>

          <div className="space-y-5">
            <SectionCard title="Progress" description={meta.next}>
              <StatusTracker status={r.status} history={r.history} vertical />
            </SectionCard>
            <SectionCard title="History" icon={History}>
              <HistoryTimeline history={r.history} />
            </SectionCard>
          </div>
        </div>

        <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />

        {/* Action bar: sticky above the bottom nav on phones */}
        <div className={cn(card, 'sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center gap-2 p-3 md:bottom-4')}>
          {canResubmit && (
            <button type="button" className={cn(btn.gold, 'flex-1 sm:flex-none')} onClick={() => setDialog('resubmit')}>
              <RotateCcw className="size-4" aria-hidden /> Resubmit
            </button>
          )}
          <button type="button" className={cn(canResubmit ? btn.outline : btn.navy, 'flex-1 sm:flex-none')} onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> Print slip
          </button>
          {canCancel && (
            <button type="button" className={cn(btn.dangerOutline, 'flex-1 sm:ml-auto sm:flex-none')} onClick={() => setDialog('cancel')}>
              <Ban className="size-4" aria-hidden /> Cancel request
            </button>
          )}
        </div>
      </Page>

      <PrintableSlip request={r} />

      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        onConfirm={() => cancel.mutate()}
        loading={cancel.isPending}
        tone="danger"
        title={`Cancel ${r.reference}?`}
        description="The request moves to your history and can’t be reopened. You can start a new one anytime."
        confirmLabel="Cancel request"
        loadingText="Cancelling…"
        cancelLabel="Keep it"
      />

      <Sheet
        open={dialog === 'resubmit'}
        onClose={() => !resubmit.isPending && setDialog(null)}
        icon={Send}
        title="Resubmit request"
        description="Tell the Registrar what you fixed, then bring the corrected form to the office."
        footer={
          <LoadingButton className="w-full" icon={Send} loading={resubmit.isPending} loadingText="Resubmitting…" onClick={() => resubmit.mutate()}>
            Resubmit
          </LoadingButton>
        }
      >
        <div className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">
          <p className="font-semibold">Registrar’s reason</p>
          <p>{r.decision_reason}</p>
        </div>
        <TextArea id="resubmit-note" className="mt-4" label="What did you fix?" optional maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} hint="Example: “Librarian signed my form.”" />
      </Sheet>
    </>
  )
}
