import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, ListChecks, Plus, Receipt, Save, Settings2, Trash2, X } from 'lucide-react'
import { createDocumentType, fetchDocumentType, updateDocumentType } from '@/api/clearance'
import { SegmentedControl, Switch } from '@/components/common/Controls'
import { FieldError, SelectField, TextArea, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { ConfirmDialog, Sheet } from '@/components/common/Overlay'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { ErrorState } from '@/components/common/States'
import DynamicForm from '@/components/documents/DynamicForm'
import { Checklist } from '@/components/requests/RequestParts'
import DocIcon from '@/components/common/DocIcon'
import { DOC_ICONS } from '@/config/docIcons'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { formatMoney } from '@/lib/format'
import { ease } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Document type editor (registrar). Four steps, saved together:
 *   1. Basics        name, description, icon, who can request it, copy options, max copies
 *   2. Form fields   the questions students answer (add, edit, reorder, remove)
 *   3. Requirements  what the registrar ticks (signatures, attachments, values)
 *   4. Fee & claim   fee, OR number needed, claim instructions
 * The "Student view" shows the form exactly as students will see it.
 * Saving creates a new VERSION; requests already submitted keep the old one (snapshot).
 */

const STEPS = [
  { key: 'basics', label: 'Basics', icon: Settings2 },
  { key: 'fields', label: 'Form fields', icon: ListChecks },
  { key: 'reqs', label: 'Requirements', icon: ListChecks },
  { key: 'fee', label: 'Fee & claim', icon: Receipt },
]
const FIELD_TYPES = [
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown' },
  { value: 'radio', label: 'Choice (radio buttons)' },
  { value: 'checkbox', label: 'Checkbox (yes / no)' },
  { value: 'file', label: 'File upload' },
]
const ITEM_TYPES = [
  { value: 'SIGNATURE', label: 'Signature' },
  { value: 'ATTACHMENT', label: 'Document attached' },
  { value: 'VALUE', label: 'Value recorded (e.g. serial no.)' },
]
const APPLIES = [
  { value: 'BOTH', label: 'Everyone' },
  { value: 'GRADUATING', label: 'Graduating only' },
  { value: 'TRANSFERRING', label: 'Transferring only' },
]

const EMPTY = {
  name: '', description: '', icon: 'FileText', categories_allowed: 'BOTH', copy_options: ['Original'], max_copies: 1,
  fee_amount: '', requires_or_number: false, claim_instructions: '', form_fields: [], requirements: [],
}
let tempId = 0
const uid = () => `new-${++tempId}`
const toKey = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50) || 'question'

export default function DocumentTypeEditor() {
  const { id } = useParams()
  const isNew = id === 'new'
  const query = useQuery({ queryKey: ['document-type', id], queryFn: () => fetchDocumentType(id), enabled: !isNew })

  if (!isNew && query.isPending) {
    return (
      <Page>
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-12 w-full rounded-full" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </Page>
    )
  }
  if (!isNew && query.isError) {
    return (
      <Page>
        <PageHeader back="/registrar/document-types" title="Document type" />
        <ErrorState title="Couldn’t load this document type" onRetry={() => query.refetch()} />
      </Page>
    )
  }
  // key = remount with fresh state when switching between documents
  return <Editor key={id} initial={isNew ? EMPTY : query.data} isNew={isNew} />
}

function Editor({ initial, isNew }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const isWide = useMediaQuery('(min-width: 1024px)')
  const [doc, setDoc] = useState(() => ({
    ...initial,
    fee_amount: initial.fee_amount ?? '',
    form_fields: initial.form_fields.map((f) => ({ ...f, _id: uid(), _keyTouched: true })),
    requirements: initial.requirements.map((r) => ({ ...r, _id: uid() })),
  }))
  const [dirty, setDirty] = useState(false)
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [previewOpen, setPreviewOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const archived = Boolean(initial.archived_at)

  // warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])

  const set = (patch) => {
    setDoc((d) => ({ ...d, ...patch }))
    setDirty(true)
  }

  const save = useMutation({
    mutationFn: (body) => (isNew ? createDocumentType(body) : updateDocumentType(initial.id, body)),
    onSuccess: (saved) => {
      setDirty(false)
      queryClient.invalidateQueries({ queryKey: ['document-types'] })
      queryClient.invalidateQueries({ queryKey: ['options'] })
      queryClient.invalidateQueries({ queryKey: ['student-document-types'] })
      queryClient.setQueryData(['document-type', String(saved.id)], saved)
      toast.success({ key: 'doctype-save', title: isNew ? 'Document type created' : `Saved as version ${saved.version}`, message: isNew ? `${saved.name} is now available to students.` : 'New requests use this version. Old requests keep theirs.' })
      navigate('/registrar/document-types')
    },
    onError: (error) => {
      const data = error?.response?.data ?? {}
      if (data.name) {
        setErrors({ name: Array.isArray(data.name) ? data.name[0] : data.name })
        setStep(0)
      }
      toast.error({ key: 'doctype-save', title: 'Couldn’t save', message: describeError(error, 'Check the highlighted fields.') })
    },
  })

  const validate = () => {
    const e = {}
    if (!doc.name.trim()) e.name = 'Enter the document name.'
    const keys = new Set()
    doc.form_fields.forEach((f) => {
      if (!f.label.trim()) e[`f-${f._id}-label`] = 'Enter the question.'
      if (!/^[a-z0-9_-]+$/.test(f.key)) e[`f-${f._id}-key`] = 'Use lowercase letters, numbers and _ only.'
      else if (keys.has(f.key)) e[`f-${f._id}-key`] = 'Another question uses this key.'
      keys.add(f.key)
      if (['select', 'radio'].includes(f.field_type) && f.options.filter((o) => o.trim()).length < 2) e[`f-${f._id}-options`] = 'Add at least 2 choices.'
    })
    doc.requirements.forEach((r) => {
      if (!r.label.trim()) e[`r-${r._id}-label`] = 'Enter the requirement.'
    })
    if (doc.fee_amount !== '' && (Number.isNaN(Number(doc.fee_amount)) || Number(doc.fee_amount) < 0)) e.fee_amount = 'Enter a valid amount, e.g. 100.00'
    setErrors(e)
    const first = Object.keys(e)[0]
    if (first) setStep(first === 'name' ? 0 : first.startsWith('f-') ? 1 : first.startsWith('r-') ? 2 : 3)
    return !first
  }

  const onSave = () => {
    if (save.isPending || !validate()) return
    const strip = ({ _id, _keyTouched, id: _serverId, field_type_label, item_type_label, ...rest }) => rest // eslint-disable-line no-unused-vars
    save.mutate({
      name: doc.name.trim(), description: doc.description, icon: doc.icon, categories_allowed: doc.categories_allowed,
      copy_options: doc.copy_options.map((o) => o.trim()).filter(Boolean), max_copies: Number(doc.max_copies) || 1,
      fee_amount: doc.fee_amount === '' ? null : Number(doc.fee_amount).toFixed(2), requires_or_number: doc.requires_or_number,
      claim_instructions: doc.claim_instructions,
      form_fields: doc.form_fields.map((f) => ({ ...strip(f), options: f.options.map((o) => o.trim()).filter(Boolean) })),
      requirements: doc.requirements.map(strip),
    })
  }

  const back = () => (dirty ? setLeaving(true) : navigate('/registrar/document-types'))
  const preview = <StudentPreview doc={doc} />

  return (
    <Page>
      <PageHeader
        eyebrow={isNew ? 'New document type' : `Version ${initial.version}${initial.usage_count ? ` · used by ${initial.usage_count} request(s)` : ''}`}
        title={isNew ? 'New document type' : doc.name || 'Untitled document'}
        description="Saving makes a new version. Requests already submitted keep the version they used."
        action={
          !isWide && (
            <button type="button" className={btn.outline} onClick={() => setPreviewOpen(true)}>
              <Eye className="size-4" aria-hidden /> Student view
            </button>
          )
        }
      >
        <button type="button" onClick={back} className="mt-2 inline-flex h-10 items-center gap-1 text-sm font-semibold text-ocean hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> All document types
        </button>
      </PageHeader>

      {archived && (
        <p className="rounded-xl bg-pending/12 p-3 text-sm font-medium text-amber-800">This document type is archived. Restore it from the list before editing.</p>
      )}

      {/* step tabs */}
      <nav aria-label="Editor steps" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <ol className="flex min-w-max gap-2">
          {STEPS.map((s, i) => (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={i === step ? 'step' : undefined}
                className={cn('relative inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors', i === step ? 'border-navy text-white' : 'border-line bg-white text-navy hover:bg-surface')}
              >
                {i === step && <motion.span layoutId="editor-step" className="absolute inset-0 rounded-full bg-navy" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                <span className="relative grid size-5 place-items-center rounded-full bg-white/20 text-xs">{i + 1}</span>
                <span className="relative">{s.label}</span>
                {s.key === 'fields' && <span className="relative text-xs opacity-80">({doc.form_fields.length})</span>}
                {s.key === 'reqs' && <span className="relative text-xs opacity-80">({doc.requirements.length})</span>}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <fieldset disabled={archived} className="min-w-0 space-y-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18, ease }} className="space-y-5">
              {step === 0 && <BasicsStep doc={doc} set={set} errors={errors} />}
              {step === 1 && <FieldsStep doc={doc} set={set} errors={errors} />}
              {step === 2 && <RequirementsStep doc={doc} set={set} errors={errors} />}
              {step === 3 && <FeeStep doc={doc} set={set} errors={errors} />}
            </motion.div>
          </AnimatePresence>
        </fieldset>
        {isWide && <aside className="sticky top-20 self-start">{preview}</aside>}
      </div>

      {/* action bar */}
      <div className={cn(card, 'sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 flex flex-wrap gap-2 p-3 md:bottom-4')}>
        <button type="button" className={cn(btn.outline, 'flex-1 sm:flex-none')} onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          <ArrowLeft className="size-4" aria-hidden /> Back
        </button>
        {step < STEPS.length - 1 && (
          <button type="button" className={cn(btn.ghost, 'flex-1 sm:flex-none')} onClick={() => setStep((s) => s + 1)}>
            Next <ArrowRight className="size-4" aria-hidden />
          </button>
        )}
        <LoadingButton className="w-full sm:ml-auto sm:w-auto" icon={Save} loading={save.isPending} loadingText="Saving…" disabled={archived || (!dirty && !isNew)} onClick={onSave}>
          {isNew ? 'Create document type' : 'Save changes'}
        </LoadingButton>
      </div>

      {!isWide && (
        <Sheet open={previewOpen} onClose={() => setPreviewOpen(false)} icon={Eye} title="Student view" description="Exactly what students will see." wide>
          {preview}
        </Sheet>
      )}
      <ConfirmDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={() => navigate('/registrar/document-types')}
        tone="danger"
        title="Leave without saving?"
        description="Your changes to this document type will be lost."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
      />
    </Page>
  )
}

/* ---------------- steps ---------------- */

function BasicsStep({ doc, set, errors }) {
  return (
    <SectionCard title="Basics" description="How the document appears in the student’s list." icon={Settings2}>
      <div className="space-y-5">
        <TextField id="dt-name" label="Document name" required maxLength={120} value={doc.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} placeholder="e.g. Certification of Enrollment" />
        <TextArea id="dt-desc" label="Short description" optional maxLength={500} value={doc.description} onChange={(e) => set({ description: e.target.value })} hint="One sentence that helps students choose." />
        <div>
          <p className="text-sm font-semibold text-ink">Icon</p>
          <div role="radiogroup" aria-label="Icon" className="mt-2 grid grid-cols-6 gap-2 sm:grid-cols-9">
            {Object.entries(DOC_ICONS).map(([name, Icon]) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={doc.icon === name}
                aria-label={name}
                onClick={() => set({ icon: name })}
                className={cn('grid aspect-square min-h-11 place-items-center rounded-xl border transition-colors', doc.icon === name ? 'border-ocean bg-ocean text-white' : 'border-line bg-white text-ocean hover:bg-ocean-tint')}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Who can request it</p>
          <SegmentedControl
            label="Who can request it"
            layoutId="dt-audience"
            value={doc.categories_allowed}
            onChange={(categories_allowed) => set({ categories_allowed })}
            options={[
              { value: 'BOTH', label: 'Both' },
              { value: 'GRADUATING', label: 'Graduating' },
              { value: 'TRANSFERRING', label: 'Transferring' },
            ]}
          />
        </div>
        <OptionsEditor id="dt-copies" label="Copy options" hint="e.g. Original, Certified true copy. Leave empty if there’s no choice." values={doc.copy_options} onChange={(copy_options) => set({ copy_options })} />
        <TextField id="dt-max" type="number" inputMode="numeric" label="Maximum copies (of each copy type)" min={1} max={50} value={doc.max_copies} onChange={(e) => set({ max_copies: e.target.value })} hint="Students can tick one or more copy types. 1 = they aren’t asked how many copies." />
      </div>
    </SectionCard>
  )
}

function FieldsStep({ doc, set, errors }) {
  const update = (index, patch) => set({ form_fields: doc.form_fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) })
  const move = (index, by) => {
    const list = [...doc.form_fields]
    const [item] = list.splice(index, 1)
    list.splice(index + by, 0, item)
    set({ form_fields: list })
  }
  const add = () =>
    set({
      form_fields: [...doc.form_fields, { _id: uid(), key: '', label: '', field_type: 'text', required: false, helper_text: '', options: [], validation: {}, applies_to: 'BOTH', _keyTouched: false }],
    })
  return (
    <SectionCard
      title="Form fields"
      description="Questions students answer. Same key on two documents = asked once."
      icon={ListChecks}
      action={
        <button type="button" onClick={add} className={cn(btn.outline, 'h-10 px-3 text-sm')}>
          <Plus className="size-4" aria-hidden /> Add question
        </button>
      }
    >
      {doc.form_fields.length === 0 ? (
        <p className="rounded-xl bg-surface p-4 text-sm text-slate">No questions yet. Students will go straight to the checklist. Tap “Add question” to ask something.</p>
      ) : (
        <ol className="space-y-4">
          {doc.form_fields.map((f, i) => (
            <li key={f._id} className="rounded-2xl border border-line p-4">
              <ItemHeader index={i} total={doc.form_fields.length} title={f.label || 'New question'} onMove={(by) => move(i, by)} onRemove={() => set({ form_fields: doc.form_fields.filter((_, j) => j !== i) })} />
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  id={`f-${f._id}-label`}
                  className="sm:col-span-2"
                  label="Question"
                  required
                  maxLength={160}
                  value={f.label}
                  error={errors[`f-${f._id}-label`]}
                  onChange={(e) => update(i, { label: e.target.value, ...(f._keyTouched ? {} : { key: toKey(e.target.value) }) })}
                />
                <SelectField id={`f-${f._id}-type`} label="Answer type" value={f.field_type} onChange={(e) => update(i, { field_type: e.target.value, validation: {} })} options={FIELD_TYPES} />
                <SelectField id={`f-${f._id}-applies`} label="Ask" value={f.applies_to} onChange={(e) => update(i, { applies_to: e.target.value })} options={APPLIES} />
                <TextField id={`f-${f._id}-help`} className="sm:col-span-2" label="Helper text" optional maxLength={255} value={f.helper_text} onChange={(e) => update(i, { helper_text: e.target.value })} />
                <TextField
                  id={`f-${f._id}-key`}
                  label="Key"
                  hint="Used to merge the same question across documents."
                  value={f.key}
                  error={errors[`f-${f._id}-key`]}
                  onChange={(e) => update(i, { key: e.target.value.toLowerCase(), _keyTouched: true })}
                />
                <div className="flex items-end">
                  <Switch checked={f.required} onChange={(required) => update(i, { required })} label="Required" description={f.field_type === 'checkbox' ? 'Must be ticked' : 'Must be answered'} />
                </div>
                {['select', 'radio'].includes(f.field_type) && (
                  <div className="sm:col-span-2">
                    <OptionsEditor id={`f-${f._id}-options`} label="Choices" values={f.options} onChange={(options) => update(i, { options })} error={errors[`f-${f._id}-options`]} />
                  </div>
                )}
                <RulesEditor field={f} onChange={(validation) => update(i, { validation })} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  )
}

/** Extra rules per answer type (all optional). */
function RulesEditor({ field: f, onChange }) {
  const v = f.validation ?? {}
  const setRule = (key, value) => {
    const next = { ...v }
    if (value === '' || value === undefined) delete next[key]
    else next[key] = value
    onChange(next)
  }
  const num = (e) => (e.target.value === '' ? '' : Number(e.target.value))
  if (f.field_type === 'number') {
    return (
      <>
        <TextField id={`f-${f._id}-min`} type="number" label="Lowest allowed" optional value={v.min ?? ''} onChange={(e) => setRule('min', num(e))} />
        <TextField id={`f-${f._id}-max`} type="number" label="Highest allowed" optional value={v.max ?? ''} onChange={(e) => setRule('max', num(e))} />
      </>
    )
  }
  if (f.field_type === 'text' || f.field_type === 'textarea') {
    return (
      <>
        <TextField id={`f-${f._id}-maxlen`} type="number" label="Max characters" optional value={v.max_length ?? ''} onChange={(e) => setRule('max_length', num(e))} />
        <TextField id={`f-${f._id}-regex`} label="Format pattern" optional hint="Advanced (regex), e.g. ^\d{4}-\d{4}$" value={v.regex ?? ''} onChange={(e) => setRule('regex', e.target.value)} />
        {v.regex && <TextField id={`f-${f._id}-regexmsg`} className="sm:col-span-2" label="Message when the format is wrong" value={v.regex_message ?? ''} onChange={(e) => setRule('regex_message', e.target.value)} />}
      </>
    )
  }
  if (f.field_type === 'file') {
    return (
      <>
        <TextField id={`f-${f._id}-types`} label="Allowed file types" hint="Comma-separated, e.g. pdf, jpg, png" value={(v.file_types ?? ['pdf', 'jpg', 'png']).join(', ')} onChange={(e) => setRule('file_types', e.target.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))} />
        <TextField id={`f-${f._id}-mb`} type="number" label="Max size (MB)" value={v.max_mb ?? 5} min={1} max={10} onChange={(e) => setRule('max_mb', num(e))} />
      </>
    )
  }
  return null
}

function RequirementsStep({ doc, set, errors }) {
  const update = (index, patch) => set({ requirements: doc.requirements.map((r, i) => (i === index ? { ...r, ...patch } : r)) })
  const move = (index, by) => {
    const list = [...doc.requirements]
    const [item] = list.splice(index, 1)
    list.splice(index + by, 0, item)
    set({ requirements: list })
  }
  const add = () => set({ requirements: [...doc.requirements, { _id: uid(), label: '', item_type: 'SIGNATURE', issued_by: '', help_text: '', required: true, is_placeholder: false, applies_to: 'BOTH' }] })
  return (
    <SectionCard
      title="Requirements"
      description="What you tick before approving. Same name + type on two documents = one item."
      icon={ListChecks}
      action={
        <button type="button" onClick={add} className={cn(btn.outline, 'h-10 px-3 text-sm')}>
          <Plus className="size-4" aria-hidden /> Add requirement
        </button>
      }
    >
      {doc.requirements.length === 0 ? (
        <p className="rounded-xl bg-surface p-4 text-sm text-slate">No requirements yet. Add the signatures or documents the student must bring.</p>
      ) : (
        <ol className="space-y-4">
          {doc.requirements.map((r, i) => (
            <li key={r._id} className="rounded-2xl border border-line p-4">
              <ItemHeader index={i} total={doc.requirements.length} title={r.label || 'New requirement'} onMove={(by) => move(i, by)} onRemove={() => set({ requirements: doc.requirements.filter((_, j) => j !== i) })} />
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField id={`r-${r._id}-label`} className="sm:col-span-2" label="Requirement" required maxLength={160} placeholder="e.g. Librarian signature" value={r.label} error={errors[`r-${r._id}-label`]} onChange={(e) => update(i, { label: e.target.value })} />
                <SelectField id={`r-${r._id}-type`} label="Type" value={r.item_type} onChange={(e) => update(i, { item_type: e.target.value })} options={ITEM_TYPES} />
                <TextField id={`r-${r._id}-by`} label="Signed / issued by" optional maxLength={120} placeholder="e.g. Librarian" value={r.issued_by} onChange={(e) => update(i, { issued_by: e.target.value })} />
                <SelectField id={`r-${r._id}-applies`} label="Needed by" value={r.applies_to} onChange={(e) => update(i, { applies_to: e.target.value })} options={APPLIES} />
                <TextField id={`r-${r._id}-help`} label="Note for students" optional maxLength={255} value={r.help_text} onChange={(e) => update(i, { help_text: e.target.value })} />
                <Switch checked={r.required} onChange={(required) => update(i, { required })} label="Required" description="Approve stays locked until it’s ticked" />
                <Switch checked={r.is_placeholder} onChange={(is_placeholder) => update(i, { is_placeholder })} label="To be confirmed" description="Shows a “To be confirmed” tag" />
              </div>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  )
}

function FeeStep({ doc, set, errors }) {
  return (
    <SectionCard title="Fee & claim" description="Shown to students and used when you mark it ready for claim." icon={Receipt}>
      <div className="space-y-5">
        <TextField id="dt-fee" label="Fee per copy (₱)" optional inputMode="decimal" placeholder="0.00" value={doc.fee_amount} error={errors.fee_amount} onChange={(e) => set({ fee_amount: e.target.value })} hint="Leave empty if free." />
        <Switch checked={doc.requires_or_number} onChange={(requires_or_number) => set({ requires_or_number })} label="OR number needed" description="Record the official receipt number before release." />
        <TextArea id="dt-claim" label="Claim instructions" optional rows={4} maxLength={1000} value={doc.claim_instructions} onChange={(e) => set({ claim_instructions: e.target.value })} hint="e.g. Bring a valid ID and the official receipt." />
      </div>
    </SectionCard>
  )
}

/* ---------------- small pieces ---------------- */

function ItemHeader({ index, total, title, onMove, onRemove }) {
  return (
    <div className="flex items-center gap-1">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">{index + 1}</span>
      <p className="min-w-0 flex-1 truncate px-1 font-semibold text-navy">{title}</p>
      <button type="button" onClick={() => onMove(-1)} disabled={index === 0} className="grid size-10 place-items-center rounded-lg text-slate hover:bg-accent disabled:opacity-30" aria-label="Move up">
        <ArrowUp className="size-4" aria-hidden />
      </button>
      <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} className="grid size-10 place-items-center rounded-lg text-slate hover:bg-accent disabled:opacity-30" aria-label="Move down">
        <ArrowDown className="size-4" aria-hidden />
      </button>
      <button type="button" onClick={onRemove} className="grid size-10 place-items-center rounded-lg text-red-700 hover:bg-danger-tint" aria-label="Remove">
        <Trash2 className="size-4" aria-hidden />
      </button>
    </div>
  )
}

/** A list of short text choices with add/remove. */
function OptionsEditor({ id, label, hint, values, onChange, error }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const v = draft.trim()
    if (!v || values.includes(v)) return
    onChange([...values, v])
    setDraft('')
  }
  return (
    <div>
      <p className="text-sm font-semibold text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-sm text-slate">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {values.map((v) => (
          <span key={v} className="inline-flex h-9 items-center gap-1 rounded-full bg-ocean-tint pr-1 pl-3 text-sm font-semibold text-ocean">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="grid size-7 place-items-center rounded-full hover:bg-white" aria-label={`Remove ${v}`}>
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder="Type a choice, then Add"
          maxLength={60}
          className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-white px-4 text-base focus:border-ocean focus:ring-4 focus:ring-ocean/15 focus:outline-none"
        />
        <button type="button" onClick={add} className={cn(btn.outline, 'h-11 px-4 text-sm')}>
          Add
        </button>
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/** Live preview of the student's view: the tile, the form and the checklist. */
function StudentPreview({ doc }) {
  const [category, setCategory] = useState(doc.categories_allowed === 'TRANSFERRING' ? 'TRANSFERRING' : 'GRADUATING')
  const [values, setValues] = useState({})
  const fits = (x) => x.applies_to === 'BOTH' || x.applies_to === category
  const fields = doc.form_fields.filter((f) => f.label.trim() && fits(f)).map((f) => ({ ...f, key: f.key || f._id, options: f.options.filter(Boolean) }))
  const reqs = doc.requirements.filter((r) => r.label.trim() && fits(r)).map((r) => ({ ...r, id: r._id, is_complete: false, item_type_label: ITEM_TYPES.find((t) => t.value === r.item_type)?.label }))
  const offered = doc.categories_allowed === 'BOTH' || doc.categories_allowed === category

  return (
    <div className="space-y-4 rounded-3xl border-2 border-dashed border-ocean/30 bg-ocean-tint/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-bold text-ocean">
          <Eye className="size-4" aria-hidden /> Student view
        </p>
        <SegmentedControl
          label="Preview as"
          layoutId="preview-cat"
          className="w-52"
          value={category}
          onChange={setCategory}
          options={[
            { value: 'GRADUATING', label: 'Graduating' },
            { value: 'TRANSFERRING', label: 'Transferring' },
          ]}
        />
      </div>
      {!offered ? (
        <p className="rounded-xl bg-white p-4 text-sm text-slate">{category === 'GRADUATING' ? 'Graduating' : 'Transferring'} students won’t see this document.</p>
      ) : (
        <>
          <div className={cn(card, 'flex items-start gap-3 p-4')}>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ocean text-white">
              <DocIcon name={doc.icon} className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-navy">{doc.name || 'Document name'}</span>
              {doc.description && <span className="block text-sm text-slate">{doc.description}</span>}
              <span className="mt-1 block text-xs font-semibold text-ocean">
                {reqs.filter((r) => r.required).length} required signatures & documents{doc.fee_amount ? ` · ${formatMoney(doc.fee_amount)}` : ''}
              </span>
            </span>
          </div>
          <div className={cn(card, 'p-4')}>
            <p className="mb-3 font-bold text-navy">A few details</p>
            <DynamicForm fields={fields} values={values} onChange={(k, v) => setValues((s) => ({ ...s, [k]: v }))} preview idPrefix="preview" />
          </div>
          <div className={cn(card, 'p-4')}>
            <p className="mb-1 font-bold text-navy">What to prepare</p>
            {reqs.length ? <Checklist items={reqs} preview /> : <p className="text-sm text-slate">Nothing to prepare.</p>}
          </div>
          {doc.claim_instructions && <p className="rounded-xl bg-white p-3 text-sm text-slate">{doc.claim_instructions}</p>}
        </>
      )}
    </div>
  )
}
