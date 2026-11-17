import { useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { z } from 'zod'
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardCheck, FileText, GraduationCap, Info, Plus, Send, Trash2 } from 'lucide-react'
import { createRequest } from '@/api/clearance'
import { SegmentedControl, Tile } from '@/components/common/Controls'
import { CheckboxField, FieldError, SelectField, TextArea, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Checklist, DetailList } from '@/components/requests/RequestParts'
import { useOptions } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { applyFieldErrors, describeError, firstFieldError } from '@/lib/errors'
import { ease } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

const STEPS = ['Type', 'Details', 'Checklist', 'Review']

const currentSchoolYear = () => {
  const now = new Date()
  const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1 // school year starts ~August
  return `${start}-${start + 1}`
}

// One schema; rules depend on the request type (checked with superRefine).
const schema = z
  .object({
    category: z.enum(['GRADUATING', 'TRANSFERRING'], { message: 'Choose Graduating or Transferring.' }),
    request_type: z.string().min(1, 'Choose what you want to request.'),
    documents: z.array(z.string()),
    copy_type: z.string(),
    purpose: z.string(),
    purpose_other: z.string().max(160),
    receiving_school: z.string().max(200),
    first_time_job_seeker: z.boolean(),
    student_note: z.string().max(1000),
    semester: z.string(),
    school_year: z.string(),
    date_of_admission: z.string(),
    thesis_title: z.string().max(255),
    with_honors: z.boolean(),
    contact_number: z.string(),
    address: z.string().max(255),
    subjects: z.array(z.object({ code: z.string(), title: z.string(), units: z.string(), instructor: z.string() })),
  })
  .superRefine((v, ctx) => {
    const need = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.request_type === 'DOCUMENT_REQUEST') {
      if (!v.documents.length) need('documents', 'Choose at least one document.')
      if (!v.copy_type) need('copy_type', 'Choose Original or Authenticated copy.')
      if (!v.purpose) need('purpose', 'Choose the purpose of your request.')
      if (['TRANSFER', 'FURTHER_STUDIES'].includes(v.purpose) && !v.receiving_school.trim()) need('receiving_school', 'Enter the name of the receiving school.')
      if (v.purpose === 'OTHERS' && !v.purpose_other.trim()) need('purpose_other', 'Tell us the purpose.')
    }
    if (v.request_type === 'GRADUATION_APPLICATION') {
      if (!v.semester) need('semester', 'Choose the semester.')
      const sy = /^(\d{4})-(\d{4})$/.exec(v.school_year.trim())
      if (!sy || Number(sy[2]) !== Number(sy[1]) + 1) need('school_year', 'Use the format 2026-2027.')
      if (!/^\d{4}-\d{2}$/.test(v.date_of_admission)) need('date_of_admission', 'Choose the month you were admitted.')
      const digits = v.contact_number.replace(/\D/g, '')
      if (digits.length < 7 || digits.length > 13) need('contact_number', 'Enter a valid number, e.g. 0917 123 4567.')
      if (!v.address.trim()) need('address', 'Enter your complete address.')
      if (!v.subjects.length) need('subjects', 'Add at least one subject.')
      v.subjects.forEach((s, i) => {
        if (!s.code.trim()) ctx.addIssue({ code: 'custom', path: ['subjects', i, 'code'], message: 'Required' })
        if (!s.instructor.trim()) ctx.addIssue({ code: 'custom', path: ['subjects', i, 'instructor'], message: 'Required' })
        const units = Number(s.units)
        if (!s.units || Number.isNaN(units) || units < 0 || units > 12) ctx.addIssue({ code: 'custom', path: ['subjects', i, 'units'], message: '0–12' })
      })
    }
  })

const DOC_FIELDS = ['documents', 'copy_type', 'purpose', 'purpose_other', 'receiving_school']
const GRAD_FIELDS = ['semester', 'school_year', 'date_of_admission', 'contact_number', 'address', 'subjects']

export default function NewRequest() {
  const { user } = useAuth()
  const options = useOptions()
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()

  const form = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      category: user.category === 'TRANSFERRING' ? 'TRANSFERRING' : 'GRADUATING', request_type: '', documents: [], copy_type: 'ORIGINAL', purpose: '', purpose_other: '', receiving_school: '',
      first_time_job_seeker: false, student_note: '', semester: '', school_year: currentSchoolYear(), date_of_admission: '',
      thesis_title: '', with_honors: false, contact_number: '', address: '',
      subjects: [{ code: '', title: '', units: '3', instructor: '' }],
    },
  })
  const { register, control, setValue, trigger, formState, setError, getValues } = form
  const values = useWatch({ control })
  const subjects = useFieldArray({ control, name: 'subjects' })

  const templates = useMemo(
    () => (options.data?.templates ?? []).filter((t) => t.category === values.category),
    [options.data, values.category],
  )
  const template = templates.find((t) => t.request_type === values.request_type)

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
      const fields = [...DOC_FIELDS, 'request_type']
      const applied = applyFieldErrors(error, setError, fields)
      const detail = error?.response?.data?.details
      if (detail) {
        for (const name of GRAD_FIELDS) {
          const msg = Array.isArray(detail[name]) ? detail[name][0] : null
          if (typeof msg === 'string') setError(name, { type: 'server', message: msg })
        }
      }
      if (applied || detail) go(1)
      toast.error({ key: 'new-request', title: 'Couldn’t submit', message: describeError(error, firstFieldError(error?.response?.data) ?? undefined) })
    },
  })

  const go = (next) => {
    setDirection(next > step ? 1 : -1)
    setStep(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const next = async () => {
    if (step === 0) {
      if (!(await trigger(['category', 'request_type'], { shouldFocus: true }))) return
    }
    if (step === 1) {
      const fields = values.request_type === 'DOCUMENT_REQUEST' ? DOC_FIELDS : GRAD_FIELDS
      if (!(await trigger(fields, { shouldFocus: true }))) return
    }
    go(step + 1)
  }

  const onSubmit = () => {
    if (submit.isPending) return // double-tap guard (the button is disabled too)
    const v = getValues()
    const body =
      v.request_type === 'DOCUMENT_REQUEST'
        ? {
            category: v.category, request_type: v.request_type, documents: v.documents, copy_type: v.copy_type, purpose: v.purpose,
            purpose_other: v.purpose === 'OTHERS' ? v.purpose_other : '',
            receiving_school: ['TRANSFER', 'FURTHER_STUDIES'].includes(v.purpose) ? v.receiving_school : '',
            first_time_job_seeker: v.first_time_job_seeker, student_note: v.student_note,
          }
        : {
            category: v.category, request_type: v.request_type, student_note: v.student_note,
            details: {
              semester: v.semester, school_year: v.school_year.trim(), date_of_admission: v.date_of_admission,
              thesis_title: v.thesis_title, with_honors: v.with_honors, contact_number: v.contact_number, address: v.address,
              subjects: v.subjects.map((s) => ({ ...s, units: Number(s.units) })),
            },
          }
    submit.mutate(body)
  }

  if (options.isPending) {
    return (
      <Page width="form">
        <Skeleton className="h-9 w-60" />
        <Skeleton className="h-14 w-full rounded-full" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </Page>
    )
  }
  if (options.isError) {
    return (
      <Page width="form">
        <ErrorState title="Couldn’t load the request form" onRetry={() => options.refetch()} />
      </Page>
    )
  }

  return (
    <Page width="form">
      <PageHeader back="/student" eyebrow="New request" title="What do you" highlight="need?" description="Pick what you need. We’ll show the exact signatures and documents to prepare." />

      <StepIndicator step={step} />

      <form onSubmit={(e) => e.preventDefault()} noValidate>
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={step}
            custom={direction}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.22, ease }}
            className="space-y-5"
          >
            {step === 0 && (
              <StepType
                templates={templates}
                category={values.category}
                onCategory={(c) => {
                  setValue('category', c, { shouldValidate: true })
                  // the checklist depends on the category, so a type picked for the other one is cleared
                  const stillThere = (options.data?.templates ?? []).some((t) => t.category === c && t.request_type === values.request_type)
                  if (!stillThere) setValue('request_type', '')
                }}
                value={values.request_type}
                error={formState.errors.request_type?.message}
                onChange={(v) => setValue('request_type', v, { shouldValidate: true })}
              />
            )}
            {step === 1 && values.request_type === 'DOCUMENT_REQUEST' && (
              <StepDocument options={options.data} values={values} register={register} setValue={setValue} errors={formState.errors} />
            )}
            {step === 1 && values.request_type === 'GRADUATION_APPLICATION' && (
              <StepGraduation options={options.data} register={register} errors={formState.errors} subjects={subjects} />
            )}
            {step === 2 && template && <StepChecklist template={template} />}
            {step === 3 && <StepReview values={values} options={options.data} template={template} user={user} onEdit={go} />}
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
            <button type="button" className={cn(btn.gold, 'flex-1 sm:ml-auto sm:flex-none')} onClick={next} disabled={!templates.length}>
              Continue <ArrowRight className="size-4" aria-hidden />
            </button>
          ) : (
            <LoadingButton className="flex-1 sm:ml-auto sm:flex-none" icon={Send} loading={submit.isPending} loadingText="Submitting…" onClick={onSubmit}>
              Submit request
            </LoadingButton>
          )}
        </div>
      </form>
    </Page>
  )
}

function StepIndicator({ step }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Steps">
      {STEPS.map((label, i) => (
        <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === step ? 'step' : undefined}>
          <span className="h-1.5 overflow-hidden rounded-full bg-line">
            <motion.span
              className="block h-full origin-left rounded-full bg-ocean"
              initial={false}
              animate={{ scaleX: i <= step ? 1 : 0 }}
              transition={{ duration: 0.25, ease }}
            />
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

function StepType({ templates, category, onCategory, value, onChange, error }) {
  return (
    <fieldset className="space-y-3" aria-label="Request type">
      {/* Graduating / Transferring belongs to the request: it decides the checklist. */}
      <div className="mb-5">
        <p className="mb-2 text-lg font-bold text-navy">This request is for</p>
        <SegmentedControl
          label="This request is for"
          layoutId="req-category"
          value={category}
          onChange={onCategory}
          options={[
            { value: 'GRADUATING', label: 'Graduating' },
            { value: 'TRANSFERRING', label: 'Transferring' },
          ]}
        />
        <p className="mt-2 text-sm text-slate">
          {category === 'GRADUATING' ? 'You are finishing your program at this school.' : 'You are moving to another school.'}
        </p>
      </div>
      <p className="mb-3 text-lg font-bold text-navy">Choose a request type</p>
      {!templates.length && (
        <EmptyState icon={Info} compact title="No request types for this choice" message="Try the other option, or contact the Registrar’s Office." />
      )}
      {templates.map((t) => (
        <Tile
          key={t.id}
          name="request_type"
          value={t.request_type}
          checked={value === t.request_type}
          onChange={() => onChange(t.request_type)}
          icon={t.request_type === 'GRADUATION_APPLICATION' ? GraduationCap : FileText}
          title={t.request_type_label}
          description={t.description}
          meta={<span className="text-xs font-semibold text-ocean">{t.items.filter((i) => i.required).length} required signatures & documents</span>}
        />
      ))}
      <FieldError id="request_type-error" message={error} />
    </fieldset>
  )
}

function StepDocument({ options, values, register, setValue, errors }) {
  const purpose = options.purposes.find((p) => p.code === values.purpose)
  const toggleDoc = (code) => {
    const set = new Set(values.documents)
    set.has(code) ? set.delete(code) : set.add(code)
    setValue('documents', [...set], { shouldValidate: true })
  }
  return (
    <>
      <SectionCard title="Documents" description="Choose one or more" icon={FileText}>
        <fieldset aria-describedby={errors.documents ? 'documents-error' : undefined}>
          <legend className="sr-only">Documents</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.documents.map((d) => (
              <Tile key={d.code} type="checkbox" checked={values.documents.includes(d.code)} onChange={() => toggleDoc(d.code)} title={d.label} />
            ))}
          </div>
          <FieldError id="documents-error" message={errors.documents?.message} />
        </fieldset>
        <div className="mt-5">
          <p className="text-sm font-semibold text-ink">Copy type</p>
          <SegmentedControl
            className="mt-2"
            label="Copy type"
            layoutId="copy-type"
            value={values.copy_type}
            onChange={(v) => setValue('copy_type', v, { shouldValidate: true })}
            options={options.copy_types.map((c) => ({ value: c.code, label: c.code === 'ORIGINAL' ? 'Original' : 'Authenticated' }))}
          />
        </div>
      </SectionCard>

      <SectionCard title="Purpose" icon={BookOpen}>
        <div className="space-y-4">
          <SelectField id="purpose" label="Purpose" required placeholder="Choose a purpose" error={errors.purpose?.message}
            options={options.purposes.map((p) => ({ value: p.code, label: p.label }))} {...register('purpose')} />
          {purpose?.needs_school && (
            <TextField id="receiving_school" label="Receiving school (“Copy for”)" required error={errors.receiving_school?.message}
              hint={options.reminders.COPY_FOR} {...register('receiving_school')} />
          )}
          {purpose?.needs_other && (
            <TextField id="purpose_other" label="Please specify" required error={errors.purpose_other?.message} {...register('purpose_other')} />
          )}
          {purpose?.note && (
            <p className="flex gap-2 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {purpose.note}
            </p>
          )}
          <CheckboxField id="ftjs" label="First Time Job Seeker" description="Check if you are availing the free document under the First Time Jobseekers Act." {...register('first_time_job_seeker')} />
          <TextArea id="student_note" label="Note to the Registrar" optional rows={2} {...register('student_note')} />
        </div>
      </SectionCard>
    </>
  )
}

function StepGraduation({ options, register, errors, subjects }) {
  return (
    <>
      <SectionCard title="Academic details" icon={GraduationCap}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField id="semester" label="Semester" required placeholder="Choose" error={errors.semester?.message}
            options={options.semesters.map((s) => ({ value: s.code, label: s.label }))} {...register('semester')} />
          <TextField id="school_year" label="School year" required placeholder="2026-2027" inputMode="numeric" error={errors.school_year?.message} {...register('school_year')} />
          <TextField id="date_of_admission" type="month" label="Date of admission" required error={errors.date_of_admission?.message} {...register('date_of_admission')} />
          <TextField id="contact_number" type="tel" label="Contact number" required placeholder="0917 123 4567" autoComplete="tel" error={errors.contact_number?.message} {...register('contact_number')} />
          <TextField id="address" className="sm:col-span-2" label="Complete address" required placeholder="Street / barangay, city, province" autoComplete="street-address" error={errors.address?.message} {...register('address')} />
          <TextField id="thesis_title" className="sm:col-span-2" label="Thesis / capstone title" optional {...register('thesis_title')} />
          <CheckboxField id="with_honors" className="sm:col-span-2" label="Graduating with possible honors" {...register('with_honors')} />
        </div>
      </SectionCard>

      <SectionCard
        title="Subjects this semester"
        description="Each instructor signs your printed form."
        icon={BookOpen}
        action={
          <button type="button" onClick={() => subjects.append({ code: '', title: '', units: '3', instructor: '' })} disabled={subjects.fields.length >= 15}
            className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ocean hover:bg-accent disabled:opacity-50">
            <Plus className="size-4" aria-hidden /> Add
          </button>
        }
      >
        <ul className="space-y-3">
          {subjects.fields.map((field, i) => {
            const e = errors.subjects?.[i] ?? {}
            return (
              <li key={field.id} className="rounded-2xl bg-surface p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-navy">Subject {i + 1}</p>
                  {subjects.fields.length > 1 && (
                    <button type="button" onClick={() => subjects.remove(i)} aria-label={`Remove subject ${i + 1}`} className="grid size-10 place-items-center rounded-full text-slate hover:bg-danger-tint hover:text-red-700">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-[1fr_88px] gap-3 sm:grid-cols-[140px_1fr_88px]">
                  <TextField id={`s-code-${i}`} label="Code" required placeholder="IT 401" error={e.code?.message} {...register(`subjects.${i}.code`)} />
                  <TextField id={`s-title-${i}`} className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" label="Descriptive title" optional {...register(`subjects.${i}.title`)} />
                  <TextField id={`s-units-${i}`} label="Units" required inputMode="decimal" error={e.units?.message} {...register(`subjects.${i}.units`)} />
                  <TextField id={`s-inst-${i}`} className="col-span-2 sm:col-span-3" label="Instructor" required placeholder="Prof. Juan Dela Cruz" error={e.instructor?.message} {...register(`subjects.${i}.instructor`)} />
                </div>
              </li>
            )
          })}
        </ul>
        <FieldError id="subjects-error" message={errors.subjects?.message ?? errors.subjects?.root?.message} />
      </SectionCard>
      <TextArea id="student_note" label="Note to the Registrar" optional rows={2} {...register('student_note')} />
    </>
  )
}

function StepChecklist({ template }) {
  return (
    <SectionCard title="Your checklist" description="Get these on paper, then bring the form to the Registrar’s Office." icon={ClipboardCheck}>
      <p className="mb-2 rounded-xl bg-ocean-tint p-3 text-sm text-navy">{template.description}</p>
      <Checklist items={template.items.map((i) => ({ ...i, is_complete: false }))} />
    </SectionCard>
  )
}

function StepReview({ values, options, template, user, onEdit }) {
  const label = (list, code) => list.find((x) => x.code === code)?.label ?? code
  const rows =
    values.request_type === 'DOCUMENT_REQUEST'
      ? [
          { label: 'Documents', value: values.documents.map((d) => label(options.documents, d)).join(', '), wide: true },
          { label: 'Copy type', value: label(options.copy_types, values.copy_type) },
          { label: 'Purpose', value: values.purpose === 'OTHERS' ? values.purpose_other : label(options.purposes, values.purpose) },
          { label: 'Receiving school', value: ['TRANSFER', 'FURTHER_STUDIES'].includes(values.purpose) ? values.receiving_school : '' },
          { label: 'First Time Job Seeker', value: values.first_time_job_seeker ? 'Yes' : '' },
          { label: 'Note', value: values.student_note, wide: true },
        ]
      : [
          { label: 'Semester', value: `${label(options.semesters, values.semester)}, S.Y. ${values.school_year}` },
          { label: 'Date of admission', value: values.date_of_admission },
          { label: 'Contact number', value: values.contact_number },
          { label: 'Address', value: values.address, wide: true },
          { label: 'Thesis title', value: values.thesis_title, wide: true },
          { label: 'Subjects', value: values.subjects.map((s) => `${s.code} (${s.units}u, ${s.instructor})`).join(' · '), wide: true },
          { label: 'Note', value: values.student_note, wide: true },
        ]
  return (
    <>
      <SectionCard
        title={template?.request_type_label}
        description={`${user.full_name} · ${user.student_id} · ${values.category === 'TRANSFERRING' ? 'Transferring' : 'Graduating'}`}
        icon={Check}
        action={
          <button type="button" onClick={() => onEdit(1)} className="h-10 rounded-full px-3 text-sm font-semibold text-ocean hover:bg-accent">
            Edit
          </button>
        }
      >
        <DetailList rows={rows} />
      </SectionCard>
      <p className="flex gap-2 rounded-2xl bg-ocean-tint p-4 text-sm text-navy">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        After you submit, print the slip from the request page, get the {template?.items.filter((i) => i.required).length} required signatures and documents, then bring them to the Registrar’s Office.
      </p>
    </>
  )
}
