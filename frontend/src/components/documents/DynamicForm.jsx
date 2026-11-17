import { useRef, useState } from 'react'
import { CheckCircle2, FileUp, Loader2, Paperclip, X } from 'lucide-react'
import { uploadStudentFile } from '@/api/clearance'
import { CheckboxField, FieldError, FieldLabel, SelectField, TextArea, TextField } from '@/components/common/FormField'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/utils'

/*
 * Draws ANY document's questions from data (the registrar defines them in Document types).
 *   <DynamicForm fields={…} values={…} errors={…} onChange={(key, value) => …} />
 * `preview` = the registrar's "Student view" (looks the same, file uploads are disabled).
 *
 * validateAnswers() mirrors the server rules so students see mistakes before sending,
 * but the SERVER always checks again (backend/apps/clearances/documents.py).
 */

export function validateAnswers(fields, values) {
  const errors = {}
  for (const f of fields) {
    const v = values[f.key]
    const rules = f.validation ?? {}
    const empty = v === undefined || v === null || v === '' || (f.field_type === 'checkbox' && !v)
    if (empty) {
      if (f.required) errors[f.key] = f.field_type === 'checkbox' ? 'Please tick this box.' : f.field_type === 'file' ? 'Upload a file.' : 'This field is required.'
      continue
    }
    if (f.field_type === 'text' || f.field_type === 'textarea') {
      const text = String(v).trim()
      const max = rules.max_length ?? (f.field_type === 'text' ? 255 : 2000)
      if (text.length > max) errors[f.key] = `Keep it under ${max} characters.`
      else if (rules.min_length && text.length < rules.min_length) errors[f.key] = `Use at least ${rules.min_length} characters.`
      else if (rules.regex) {
        try {
          if (!new RegExp(`^(?:${rules.regex})$`).test(text)) errors[f.key] = rules.regex_message || 'This doesn’t look right. Check the format.'
        } catch {
          /* a broken pattern never blocks the student */
        }
      }
    }
    if (f.field_type === 'number') {
      const n = Number(v)
      if (Number.isNaN(n)) errors[f.key] = 'Enter a number.'
      else if (rules.min !== undefined && rules.min !== '' && n < Number(rules.min)) errors[f.key] = `Must be at least ${rules.min}.`
      else if (rules.max !== undefined && rules.max !== '' && n > Number(rules.max)) errors[f.key] = `Must be at most ${rules.max}.`
    }
    if ((f.field_type === 'select' || f.field_type === 'radio') && !(f.options ?? []).includes(v)) errors[f.key] = 'Choose one of the options.'
  }
  return errors
}

/** What to send to the server for each answer (file → its upload id). */
export function answersForSubmit(fields, values) {
  const out = {}
  for (const f of fields) {
    const v = values[f.key]
    if (f.field_type === 'file') out[f.key] = v?.id ?? ''
    else if (f.field_type === 'checkbox') out[f.key] = Boolean(v)
    else out[f.key] = v ?? ''
  }
  return out
}

export default function DynamicForm({ fields, values, errors = {}, onChange, preview = false, idPrefix = 'q' }) {
  if (!fields.length) {
    return <p className="rounded-xl bg-surface p-4 text-sm text-slate">No questions for this document. The student goes straight to the checklist.</p>
  }
  return (
    <div className="space-y-5">
      {fields.map((f) => (
        <Question key={f.key} field={f} id={`${idPrefix}-${f.key}`} value={values[f.key]} error={errors[f.key]} onChange={(v) => onChange(f.key, v)} preview={preview} />
      ))}
    </div>
  )
}

function Question({ field: f, id, value, error, onChange, preview }) {
  const common = { id, label: f.label, required: f.required, hint: f.helper_text || undefined, error }
  const rules = f.validation ?? {}
  switch (f.field_type) {
    case 'textarea':
      return <TextArea {...common} rows={4} maxLength={rules.max_length ?? 2000} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'number':
      return (
        <TextField {...common} type="number" inputMode="numeric" min={rules.min} max={rules.max} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : e.target.value)} />
      )
    case 'date':
      return <TextField {...common} type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'select':
      return <SelectField {...common} placeholder="Choose…" value={value ?? ''} onChange={(e) => onChange(e.target.value)} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} />
    case 'radio':
      return (
        <fieldset aria-describedby={error ? `${id}-error` : undefined}>
          <legend className="text-sm font-semibold text-ink">
            {f.label}
            {f.required && <span className="ml-0.5 text-red-700" aria-hidden>*</span>}
          </legend>
          {f.helper_text && <p className="mt-1 text-sm text-slate">{f.helper_text}</p>}
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(f.options ?? []).map((o) => (
              <label
                key={o}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-white px-4 py-2 transition-colors',
                  value === o ? 'border-ocean bg-ocean-tint' : 'border-line hover:bg-surface',
                )}
              >
                <input type="radio" name={id} value={o} checked={value === o} onChange={() => onChange(o)} className="size-5 accent-ocean" />
                <span className="font-medium text-ink">{o}</span>
              </label>
            ))}
          </div>
          <FieldError id={`${id}-error`} message={error} />
        </fieldset>
      )
    case 'checkbox':
      return (
        <div>
          <CheckboxField id={id} label={`${f.label}${f.required ? ' *' : ''}`} description={f.helper_text || undefined} checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          <FieldError id={`${id}-error`} message={error} />
        </div>
      )
    case 'file':
      return <FileQuestion field={f} id={id} value={value} error={error} onChange={onChange} preview={preview} />
    default:
      return <TextField {...common} maxLength={rules.max_length ?? 255} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
  }
}

/** File question: uploads right away, then the answer is the upload's id. */
function FileQuestion({ field: f, id, value, error, onChange, preview }) {
  const toast = useToast()
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const types = (f.validation?.file_types ?? ['pdf', 'jpg', 'jpeg', 'png']).map((t) => t.toLowerCase().replace(/^\./, ''))
  const maxMb = Number(f.validation?.max_mb ?? 5)

  const pick = async (file) => {
    if (!file || uploading) return
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!types.includes(ext)) {
      toast.error({ key: `file-${id}`, title: 'Wrong file type', message: `Allowed: ${types.join(', ')}.` })
      return
    }
    if (file.size > maxMb * 1024 * 1024) {
      toast.error({ key: `file-${id}`, title: 'File too large', message: `The file must be under ${maxMb} MB.` })
      return
    }
    setUploading(true)
    try {
      onChange(await uploadStudentFile(file))
    } catch (err) {
      toast.error({ key: `file-${id}`, title: 'Couldn’t upload the file', message: describeError(err) })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <FieldLabel id={id} label={f.label} required={f.required} />
      {f.helper_text && <p className="mt-1 text-sm text-slate">{f.helper_text}</p>}
      {value?.id ? (
        <div className="mt-2 flex items-center gap-3 rounded-xl border border-approved/40 bg-approved/8 px-4 py-3">
          <CheckCircle2 className="size-5 shrink-0 text-green-700" aria-hidden />
          <span className="min-w-0 flex-1 truncate font-medium text-ink">
            <Paperclip className="mr-1 inline size-4" aria-hidden />
            {value.name}
          </span>
          <button type="button" onClick={() => onChange('')} className="grid size-10 place-items-center rounded-full text-slate hover:bg-white" aria-label="Remove file">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <button
          type="button"
          id={id}
          disabled={preview || uploading}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3 font-semibold transition-colors',
            error ? 'border-rejected/60 text-red-700' : 'border-line text-navy hover:border-ocean hover:bg-ocean-tint',
            (preview || uploading) && 'cursor-not-allowed opacity-70',
          )}
        >
          {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <FileUp className="size-5" aria-hidden />}
          {uploading ? 'Uploading…' : preview ? 'Students upload their file here' : `Choose file (${types.join(', ')}, max ${maxMb} MB)`}
        </button>
      )}
      <input ref={inputRef} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={types.map((t) => `.${t}`).join(',')} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}
