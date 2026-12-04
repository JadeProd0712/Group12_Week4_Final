import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, ClipboardCheck, Info, Minus, Plus, Send } from 'lucide-react'
import { createRequest, fetchStudentDocumentTypes } from '@/api/clearance'
import { SearchBar, SegmentedControl } from '@/components/common/Controls'
import { FieldError, TextArea } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import DynamicForm, { answersForSubmit, validateAnswers } from '@/components/documents/DynamicForm'
import { Checklist, DetailList } from '@/components/requests/RequestParts'
import DocIcon from '@/components/common/DocIcon'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { copySummary, formatMoney } from '@/lib/format'
import { ease } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * New request wizard, built ENTIRELY from the Document types the registrar set up:
 *   1. Documents  — Graduating/Transferring + pick one or more documents (copy type, copies)
 *   2. Details    — the questions of the chosen documents (same question on 2 documents = asked once)
 *   3. Checklist  — merged signatures/documents to prepare (one Program Head signature covers all)
 *   4. Review     — check everything, submit
 * The server snapshots the forms on submit and checks every answer again.
 */

const STEPS = ['Documents', 'Details', 'Checklist', 'Review']

/** Same merge rules as the server (backend/apps/clearances/documents.py). */
function mergeFields(docs) {
  const seen = new Map()
  for (const d of docs) {
    for (const f of d.form_fields) {
      if (seen.has(f.key)) seen.get(f.key).required ||= f.required
      else seen.set(f.key, { ...f })
    }
  }
  return [...seen.values()]
}
function mergeRequirements(docs) {
  const seen = new Map()
  for (const d of docs) {
    for (const r of d.requirements) {
      const key = `${r.label.trim().toLowerCase()}|${r.item_type}`
      if (seen.has(key)) seen.get(key).required ||= r.required
      else seen.set(key, { ...r, id: key })
    }
  }
  return [...seen.values()]
}

export default function NewRequest() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const [category, setCategory] = useState(user.category === 'TRANSFERRING' ? 'TRANSFERRING' : 'GRADUATING')
  // { [docId]: { lines: [{ option: 'Original', copies: 1 }, { option: 'Certified true copy', copies: 2 }] } }
  // One line per copy type the student ticked (a document without copy types has one line with option '').
  const [chosen, setChosen] = useState({})
  const [answers, setAnswers] = useState({})
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState({})
  const [pickError, setPickError] = useState(null)
  const [search, setSearch] = useState('')

  const types = useQuery({ queryKey: ['student-document-types', category], queryFn: () => fetchStudentDocumentTypes(category), staleTime: 60_000 })
  const all = useMemo(() => types.data?.results ?? [], [types.data])
  const selected = all.filter((d) => chosen[d.id])
  const fields = useMemo(() => mergeFields(selected), [selected])
  const requirements = useMemo(() => mergeRequirements(selected), [selected])
  const totalCopies = (id) => (chosen[id]?.lines ?? []).reduce((n, l) => n + l.copies, 0) || 1
  const fee = selected.reduce((sum, d) => sum + (d.fee_amount ? Number(d.fee_amount) * totalCopies(d.id) : 0), 0)
  const shown = all.filter((d) => !search || d.name.toLowerCase().includes(search.toLowerCase()))

  const submit = useMutation({
    mutationFn: createRequest,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['student-summary'] })
      queryClient.invalidateQueries({ queryKey: ['my-requests'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast.success({ key: 'new-request', title: 'Request submitted', message: `${data.reference}: now get the signatures on your checklist.` })
      navigate(`/student/requests/${data.id}`, { replace: true })
    },
    onError: (error) => {
      const serverAnswers = error?.response?.data?.answers
      if (serverAnswers && typeof serverAnswers === 'object' && !Array.isArray(serverAnswers)) {
        setErrors(serverAnswers)
        go(1)
      } else if (error?.response?.data?.documents) {
        go(0)
      }
      toast.error({ key: 'new-request', title: 'Couldn’t submit', message: describeError(error) })
    },
  })

  const go = (next) => {
    setDirection(next > step ? 1 : -1)
    setStep(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const changeCategory = (c) => {
    setCategory(c)
    setChosen({}) // documents differ per category
    setAnswers({})
    setErrors({})
  }

  const toggle = (d) => {
    setPickError(null)
    setChosen((prev) => {
      const next = { ...prev }
      if (next[d.id]) delete next[d.id]
      else next[d.id] = { lines: [{ option: d.copy_options[0] ?? '', copies: 1 }] } // first copy type ticked
      return next
    })
  }

  const next = () => {
    if (step === 0 && !selected.length) {
      setPickError('Choose at least one document.')
      return
    }
    if (step === 1) {
      const found = validateAnswers(fields, answers)
      setErrors(found)
      if (Object.keys(found).length) {
        document.getElementById(`q-${Object.keys(found)[0]}`)?.focus()
        return
      }
    }
    go(step + 1)
  }

  const onSubmit = () => {
    if (submit.isPending) return // double-tap guard (the button is disabled too)
    submit.mutate({
      category,
      // Documents with copy types send every ticked type; others just send how many copies.
      documents: selected.map((d) =>
        d.copy_options.length
          ? { document_type: d.id, copy_choices: chosen[d.id].lines }
          : { document_type: d.id, copies: chosen[d.id].lines[0].copies },
      ),
      answers: answersForSubmit(fields, answers),
      student_note: note,
    })
  }

  return (
    <Page width="form">
      <PageHeader back="/student" eyebrow="New request" title="What do you" highlight="need?" description="Pick your documents. We’ll show the exact signatures and requirements to prepare." />

      <StepIndicator step={step} />

      <AnimatePresence mode="wait" custom={direction} initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: direction * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -24 }}
          transition={{ duration: 0.22, ease }}
          className="space-y-5"
        >
          {step === 0 && (
            <>
              <div>
                <p className="mb-2 text-lg font-bold text-navy">This request is for</p>
                <SegmentedControl
                  label="This request is for"
                  layoutId="req-category"
                  value={category}
                  onChange={changeCategory}
                  options={[
                    { value: 'GRADUATING', label: 'Graduating' },
                    { value: 'TRANSFERRING', label: 'Transferring' },
                  ]}
                />
                <p className="mt-2 text-sm text-slate">{category === 'GRADUATING' ? 'You are finishing your program at this school.' : 'You are moving to another school.'}</p>
              </div>

              <div className="flex items-end justify-between gap-3">
                <p className="text-lg font-bold text-navy">Choose your documents</p>
                {selected.length > 0 && <span className="rounded-full bg-navy px-3 py-1 text-sm font-bold text-white">{selected.length} selected</span>}
              </div>
              {all.length > 6 && <SearchBar value={search} onChange={setSearch} placeholder="Search documents, e.g. Transcript" />}

              {types.isPending ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-20 w-full rounded-2xl" />
                  ))}
                </div>
              ) : types.isError ? (
                <ErrorState title="Couldn’t load the documents" onRetry={() => types.refetch()} />
              ) : all.length === 0 ? (
                <EmptyState icon={Info} title="No documents available" message="The Registrar’s Office hasn’t set up documents for this category yet. Please contact them." />
              ) : shown.length === 0 ? (
                <EmptyState compact icon={Info} title="No matching documents" message="Try another word." />
              ) : (
                <ul className="space-y-3" aria-label="Documents">
                  {shown.map((d) => (
                    <DocumentTile key={d.id} doc={d} choice={chosen[d.id]} onToggle={() => toggle(d)} onLines={(lines) => setChosen((p) => ({ ...p, [d.id]: { lines } }))} />
                  ))}
                </ul>
              )}
              <div aria-live="polite">
                <FieldError id="pick-error" message={pickError} />
              </div>
            </>
          )}

          {step === 1 && (
            <SectionCard title="A few details" description={selected.map((d) => d.name).join(' · ')} icon={Info}>
              <DynamicForm
                fields={fields}
                values={answers}
                errors={errors}
                onChange={(key, value) => {
                  setAnswers((a) => ({ ...a, [key]: value }))
                  if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
                }}
              />
              <TextArea id="student-note" className="mt-5" label="Note to the Registrar" optional maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} hint="Anything they should know." />
            </SectionCard>
          )}

          {step === 2 && (
            <SectionCard title="What to prepare" description="Get these on paper, then bring them to the Registrar’s Office." icon={ClipboardCheck}>
              {requirements.length ? (
                <Checklist
                  items={requirements.map((r) => ({ ...r, is_complete: false }))}
                  preview
                  preparation
                />
              ) : (
                <p className="text-sm text-slate">Nothing extra to prepare for these documents.</p>
              )}
              {selected.length > 1 && (
                <p className="mt-4 flex gap-2 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  You chose {selected.length} documents. Signatures they share are listed once, so one signature covers all of them.
                </p>
              )}
            </SectionCard>
          )}

          {step === 3 && (
            <>
              <SectionCard
                title="Check your request"
                description={`${user.full_name} · ${user.student_id} · ${category === 'TRANSFERRING' ? 'Transferring' : 'Graduating'}`}
                icon={Check}
                action={
                  <button type="button" onClick={() => go(1)} className="h-10 rounded-full px-3 text-sm font-semibold text-ocean hover:bg-accent">
                    Edit
                  </button>
                }
              >
                <DetailList
                  rows={[
                    {
                      label: 'Documents',
                      wide: true,
                      value: (
                        <ul className="space-y-1">
                          {selected.map((d) => (
                            <li key={d.id}>
                              <strong className="text-navy">{d.name}</strong>
                              {[copySummary(chosen[d.id].lines.filter((l) => l.option), totalCopies(d.id))].filter(Boolean).map((t) => ` · ${t}`)}
                            </li>
                          ))}
                        </ul>
                      ),
                    },
                    ...fields.map((f) => ({ label: f.label, value: displayAnswer(f, answers[f.key]), wide: f.field_type === 'textarea' })),
                    { label: 'Estimated fee', value: fee ? formatMoney(fee) : null },
                    { label: 'Note', value: note, wide: true },
                  ]}
                />
              </SectionCard>
              <p className="flex gap-2 rounded-2xl bg-ocean-tint p-4 text-sm text-navy">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                After you submit, print the slip from the request page, get the {requirements.filter((r) => r.required).length} required signatures and documents, then bring them to the Registrar’s Office.
              </p>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Sticky action bar (above the bottom nav on phones) */}
      <div className={cn(card, 'sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 mt-6 flex gap-2 p-3 md:bottom-4')}>
        {step > 0 ? (
          <button type="button" className={cn(btn.outline, 'flex-1 sm:flex-none')} onClick={() => go(step - 1)} disabled={submit.isPending}>
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
        ) : (
          <Link to="/student" className={cn(btn.ghost, 'flex-1 sm:flex-none')}>
            Cancel
          </Link>
        )}
        {step < STEPS.length - 1 ? (
          <button type="button" className={cn(btn.gold, 'flex-1 sm:ml-auto sm:flex-none')} onClick={next}>
            Continue <ArrowRight className="size-4" aria-hidden />
          </button>
        ) : (
          <LoadingButton className="flex-1 sm:ml-auto sm:flex-none" icon={Send} loading={submit.isPending} loadingText="Submitting…" onClick={onSubmit}>
            Submit request
          </LoadingButton>
        )}
      </div>
    </Page>
  )
}

function displayAnswer(field, value) {
  if (field.field_type === 'checkbox') return value ? 'Yes' : 'No'
  if (field.field_type === 'file') return value?.name ?? ''
  return value === undefined || value === null ? '' : String(value)
}

/** A selectable document card. When selected, it shows the copy types (one or more) and number of copies. */
function DocumentTile({ doc, choice, onToggle, onLines }) {
  const selected = Boolean(choice)
  const required = doc.requirements.filter((r) => r.required).length
  return (
    <li className={cn(card, 'overflow-hidden transition-[border-color,box-shadow] duration-200', selected && 'border-ocean ring-2 ring-ocean/15')}>
      <label className="flex cursor-pointer items-start gap-3 p-4">
        <input type="checkbox" className="sr-only" checked={selected} onChange={onToggle} />
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl transition-colors', selected ? 'bg-ocean text-white' : 'bg-ocean-tint text-ocean')}>
          <DocIcon name={doc.icon} className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-navy">{doc.name}</span>
          {doc.description && <span className="mt-0.5 block text-sm text-slate">{doc.description}</span>}
          <span className="mt-1 block text-xs font-semibold text-ocean">
            {required} required signature{required === 1 ? '' : 's'} & documents{doc.fee_amount ? ` · ${formatMoney(doc.fee_amount)}` : ''}
          </span>
        </span>
        <span aria-hidden className={cn('mt-1 grid size-6 shrink-0 place-items-center rounded-md border-2 transition-colors', selected ? 'border-ocean bg-ocean text-white' : 'border-input bg-white')}>
          <Check className={cn('size-4', selected ? 'opacity-100' : 'opacity-0')} strokeWidth={3} />
        </span>
      </label>
      {selected && doc.copy_options.length > 1 && (
        // Several copy types: tick one OR MORE (e.g. Original and Certified true copy), each with its own count.
        <fieldset className="border-t border-line bg-surface/60 p-4">
          <legend className="sr-only">Copy type for {doc.name}</legend>
          <p className="text-sm font-semibold text-ink" aria-hidden>Copy type</p>
          <p className="text-xs text-slate">Choose one or more.{doc.max_copies > 1 ? ` Up to ${doc.max_copies} copies of each.` : ''}</p>
          <ul className="mt-2 space-y-2">
            {doc.copy_options.map((option) => {
              const line = choice.lines.find((l) => l.option === option)
              const onlyOne = Boolean(line) && choice.lines.length === 1 // at least one copy type must stay ticked
              const toggleOption = () => {
                if (line) onLines(choice.lines.filter((l) => l.option !== option))
                // keep the registrar's order of copy types
                else onLines(doc.copy_options.filter((o) => o === option || choice.lines.some((l) => l.option === o)).map((o) => choice.lines.find((l) => l.option === o) ?? { option: o, copies: 1 }))
              }
              return (
                <li key={option} className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-white p-2 pl-3', line ? 'border-ocean' : 'border-line')}>
                  <label className={cn('flex min-h-11 min-w-0 flex-1 items-center gap-3', onlyOne ? 'cursor-default' : 'cursor-pointer')}>
                    <input type="checkbox" className="size-5 shrink-0 accent-ocean" checked={Boolean(line)} disabled={onlyOne} onChange={toggleOption} aria-describedby={onlyOne ? `copy-hint-${doc.id}` : undefined} />
                    <span className="min-w-0 font-semibold text-navy">{option}</span>
                  </label>
                  {line && doc.max_copies > 1 && (
                    <CopyStepper label={option} value={line.copies} max={doc.max_copies} onChange={(copies) => onLines(choice.lines.map((l) => (l.option === option ? { ...l, copies } : l)))} />
                  )}
                </li>
              )
            })}
          </ul>
          {choice.lines.length === 1 && (
            <p id={`copy-hint-${doc.id}`} className="mt-2 text-xs text-slate">
              At least one copy type is needed. To remove this document, untick it above.
            </p>
          )}
        </fieldset>
      )}
      {selected && doc.copy_options.length <= 1 && doc.max_copies > 1 && (
        // One (or no) copy type: just ask how many copies.
        <div className="border-t border-line bg-surface/60 p-4">
          <p className="text-sm font-semibold text-ink">Number of copies{doc.copy_options[0] ? ` (${doc.copy_options[0]})` : ''}</p>
          <div className="mt-2">
            <CopyStepper label={doc.name} value={choice.lines[0].copies} max={doc.max_copies} onChange={(copies) => onLines([{ ...choice.lines[0], copies }])} />
          </div>
        </div>
      )}
    </li>
  )
}

/** − 2 + counter for the number of copies (48px buttons). */
function CopyStepper({ label, value, max, onChange }) {
  return (
    <div className="flex h-12 w-fit shrink-0 items-center rounded-xl border border-line bg-white">
      <button type="button" className="grid size-12 place-items-center rounded-l-xl text-navy hover:bg-surface disabled:opacity-40" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label={`Fewer copies of ${label}`}>
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="w-10 text-center font-bold text-navy tabular-nums" aria-live="polite" aria-label={`${value} ${value === 1 ? 'copy' : 'copies'} of ${label}`}>
        {value}
      </span>
      <button type="button" className="grid size-12 place-items-center rounded-r-xl text-navy hover:bg-surface disabled:opacity-40" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`More copies of ${label}`}>
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  )
}

function StepIndicator({ step }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Steps">
      {STEPS.map((label, i) => (
        <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === step ? 'step' : undefined}>
          <span className="h-1.5 overflow-hidden rounded-full bg-line">
            <motion.span className="block h-full origin-left rounded-full bg-ocean" initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={{ duration: 0.25, ease }} />
          </span>
          <span className={cn('text-xs font-semibold', i === step ? 'text-navy' : 'text-slate')}>
            <span className="sm:hidden">{i === step ? label : ''}</span>
            <span className="hidden sm:inline">
              {i + 1}. {label}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}
