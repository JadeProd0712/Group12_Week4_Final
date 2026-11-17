import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Check, ChevronRight, Clock, FileText, GraduationCap, Hash, Paperclip, PenLine } from 'lucide-react'
import { ProgressBar } from '@/components/common/Page'
import StatusBadge from '@/components/common/StatusBadge'
import { STATUS } from '@/config/status'
import { formatDate, formatDateTime, timeAgo } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Pieces shared by the student and registrar screens:
 *   RequestCard   (phones)   ·  RequestTable (desktop)
 *   Checklist     (items with state, read-only or with checkboxes for the registrar)
 *   HistoryTimeline · DetailList · RequestTypeIcon
 */

export function RequestTypeIcon({ type, className }) {
  const Icon = type === 'GRADUATION_APPLICATION' ? GraduationCap : FileText
  return (
    <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean', className)}>
      <Icon className="size-5" aria-hidden />
    </span>
  )
}

/** List card: title, one status badge, two metadata lines, progress, chevron. Whole card is the link. */
export function RequestCard({ request, to, showStudent = false }) {
  const r = request
  return (
    <motion.li variants={fadeUp} className="list-none">
      <Link
        to={to}
        className={cn(card, 'block p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.99]')}
      >
        <div className="flex items-start gap-3">
          <RequestTypeIcon type={r.request_type} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-navy">{showStudent ? r.student.full_name : r.request_type_label}</p>
            <p className="truncate text-sm text-slate">
              {showStudent ? `${r.student.student_id} · ${r.request_type_label}` : `${r.reference} · ${r.category_label}`}
            </p>
          </div>
          <ChevronRight className="mt-1 size-5 shrink-0 text-slate" aria-hidden />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={r.status} />
          <span className="text-xs font-medium text-slate">Updated {timeAgo(r.updated_at)}</span>
        </div>
        {r.status === 'UNDER_REVIEW' && r.items_total > 0 && (
          <ProgressBar className="mt-3" value={r.items_done} total={r.items_total} />
        )}
      </Link>
    </motion.li>
  )
}

export function RequestCardList({ requests, linkFor, showStudent }) {
  return (
    <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-3">
      {requests.map((r) => (
        <RequestCard key={r.id} request={r} to={linkFor(r)} showStudent={showStudent} />
      ))}
    </motion.ul>
  )
}

/**
 * Desktop table: row hover, whole row opens the request.
 *
 * Bug fixed (2026-11-17): the header used `sticky top-16` inside a card with overflow-hidden.
 * A sticky element sticks inside its nearest scrolling box, so it pushed itself 64px down
 * INSIDE the card and covered the first row; with one request the table looked empty.
 * Tables are paginated (10 rows), so the header doesn't need to be sticky.
 */
export function RequestTable({ requests, linkFor, showStudent = false, dateLabel = 'Submitted', dateKey = 'created_at' }) {
  return (
    <div className={cn(card, 'overflow-hidden')}>
      <table className="w-full text-left text-sm">
        <thead className="bg-surface text-xs font-bold tracking-wide text-slate uppercase">
          <tr>
            {showStudent && <th className="px-5 py-3.5">Student</th>}
            <th className="px-5 py-3.5">Request</th>
            <th className="px-5 py-3.5">Status</th>
            <th className="px-5 py-3.5">Checklist</th>
            <th className="px-5 py-3.5">{dateLabel}</th>
            <th className="w-10 px-3" aria-label="Open" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {requests.map((r) => (
            <tr key={r.id} className="group relative transition-colors hover:bg-ocean-tint/60">
              {showStudent && (
                <td className="px-5 py-4">
                  <p className="font-semibold text-navy">{r.student.full_name}</p>
                  <p className="text-slate">{r.student.student_id} · {r.category_label}</p>
                </td>
              )}
              <td className="px-5 py-4">
                {/* the link covers the whole row (after:absolute) so any click opens it */}
                <Link to={linkFor(r)} className="font-semibold text-navy after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline">
                  {r.request_type_label}
                </Link>
                <p className="text-slate">{r.reference}</p>
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={r.status} />
              </td>
              <td className="px-5 py-4 text-slate tabular-nums">
                {r.items_done}/{r.items_total} done
              </td>
              <td className="px-5 py-4 whitespace-nowrap text-slate">{formatDate(r[dateKey] ?? r.created_at)}</td>
              <td className="px-3 py-4 text-slate">
                <ChevronRight className="size-5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const ITEM_ICON = { SIGNATURE: PenLine, ATTACHMENT: Paperclip, VALUE: Hash }

/**
 * Checklist of requirements. Read-only for students.
 * Registrar passes `onToggle(item, checked)` + `editable` to get big tappable checkboxes.
 */
export function Checklist({ items, editable = false, onToggle, pendingId, preview = false }) {
  // preview = a template (Checklists page): no "verified / not yet" line
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const Icon = ITEM_ICON[item.item_type] ?? PenLine
        const busy = pendingId === item.id
        const content = (
          <>
            <span
              className={cn(
                'mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors duration-200',
                item.is_complete ? 'border-approved bg-approved text-white' : 'border-input bg-white text-transparent',
                busy && 'animate-pulse',
              )}
              aria-hidden
            >
              <Check className="size-4" strokeWidth={3} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={cn('font-semibold', item.is_complete ? 'text-navy' : 'text-ink')}>{item.label}</span>
                {!item.required && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-slate">If applicable</span>}
                {item.is_placeholder && <span className="rounded-full bg-pending/15 px-2 py-0.5 text-xs font-semibold text-amber-800">To be confirmed</span>}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-slate">
                <Icon className="size-3.5" aria-hidden />
                {item.item_type_label}
                {item.issued_by && <span>· {item.issued_by}</span>}
              </span>
              {item.help_text && <span className="mt-1 block text-sm text-slate">{item.help_text}</span>}
              {preview ? null : item.is_complete ? (
                <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-green-700">
                  <Check className="size-3.5" aria-hidden /> Verified {item.completed_at ? formatDateTime(item.completed_at) : ''}
                  {item.completed_by_name && editable && ` by ${item.completed_by_name}`}
                </span>
              ) : (
                <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-800">
                  <Clock className="size-3.5" aria-hidden /> Not yet verified
                </span>
              )}
            </span>
          </>
        )
        return (
          <li key={item.id}>
            {editable ? (
              <label className={cn('-mx-2 flex min-h-14 cursor-pointer items-start gap-3 rounded-xl px-2 py-3 hover:bg-surface', busy && 'cursor-wait')}>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={item.is_complete}
                  disabled={busy}
                  onChange={(e) => onToggle(item, e.target.checked)}
                  aria-label={`${item.label}: ${item.is_complete ? 'verified' : 'not verified'}`}
                />
                {content}
              </label>
            ) : (
              <div className="flex items-start gap-3 py-3">{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Status history, newest first. */
export function HistoryTimeline({ history }) {
  const rows = [...history].reverse()
  return (
    <ol className="relative space-y-5 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-0.5 before:bg-line">
      {rows.map((h) => {
        const meta = STATUS[h.to_status]
        return (
          <li key={h.id} className="relative">
            <span className="absolute top-1.5 -left-6 size-4 rounded-full border-[3px] border-white bg-ocean ring-1 ring-line" aria-hidden />
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={h.to_status} label={meta?.label} />
              <span className="text-xs text-slate">{formatDateTime(h.created_at)}</span>
            </div>
            <p className="mt-1 text-sm text-slate">by {h.actor_name}</p>
            {h.note && <p className="mt-1.5 rounded-xl bg-surface px-3 py-2 text-sm text-ink">“{h.note}”</p>}
          </li>
        )
      })}
    </ol>
  )
}

/** Label/value pairs (two columns on wider screens). */
export function DetailList({ rows }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {rows
        .filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '')
        .map((r) => (
          <div key={r.label} className={r.wide ? 'sm:col-span-2' : undefined}>
            <dt className="text-xs font-bold tracking-wide text-slate uppercase">{r.label}</dt>
            <dd className="mt-1 text-ink">{r.value}</dd>
          </div>
        ))}
    </dl>
  )
}

/** Rows describing a request (used by both roles). */
export function requestDetailRows(r, options) {
  const semester = options?.semesters?.find((s) => s.code === r.details?.semester)?.label
  if (r.request_type === 'GRADUATION_APPLICATION') {
    const d = r.details ?? {}
    return [
      { label: 'Semester', value: semester && `${semester}, S.Y. ${d.school_year}` },
      { label: 'Date of admission', value: d.date_of_admission },
      { label: 'Thesis / capstone title', value: d.thesis_title, wide: true },
      { label: 'Graduating with honors', value: d.with_honors ? 'Possible honors' : 'No' },
      { label: 'Contact number', value: d.contact_number },
      { label: 'Address', value: d.address, wide: true },
      {
        label: 'Subjects this semester',
        wide: true,
        value: d.subjects?.length ? (
          <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
            {d.subjects.map((s, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-semibold text-navy">
                  {s.code}
                  {s.title && <span className="font-normal text-slate"> · {s.title}</span>}
                </span>
                <span className="text-slate">
                  {s.units} units · {s.instructor}
                </span>
              </li>
            ))}
          </ul>
        ) : null,
      },
      { label: 'Note', value: r.student_note, wide: true },
    ]
  }
  return [
    { label: 'Documents', value: r.document_labels?.join(', '), wide: true },
    { label: 'Copy type', value: r.copy_type_label },
    { label: 'Purpose', value: r.purpose === 'OTHERS' ? r.purpose_other : r.purpose_label },
    { label: 'Receiving school (“Copy for”)', value: r.receiving_school, wide: true },
    { label: 'First Time Job Seeker', value: r.first_time_job_seeker ? 'Yes' : null },
    { label: 'Note', value: r.student_note, wide: true },
  ]
}
