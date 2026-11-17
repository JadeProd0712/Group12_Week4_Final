import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, FolderClock, RotateCcw, Upload, XCircle } from 'lucide-react'
import { downloadFile, importStudents } from '@/api/clearance'
import LoadingButton from '@/components/common/LoadingButton'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import { ease } from '@/lib/motion'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { plural } from '@/lib/format'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Bulk import, in 3 steps:
 *   1. Upload   — download the template, then drop / pick a .csv or .xlsx file
 *   2. Preview  — the server checks EVERY row without saving (Student ID format, email,
 *                 category, required fields, duplicates in the file and in ClearTrack)
 *   3. Done     — only valid rows were saved; rejected rows are kept with reasons and can be
 *                 exported as CSV (with a "reason" column) to fix and upload again.
 */

const STEPS = ['Upload', 'Check', 'Done']
const ACCEPT = '.csv,.xlsx'
const MAX_BYTES = 2 * 1024 * 1024

export default function ImportStudents() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [templateLoading, setTemplateLoading] = useState(false)
  const inputRef = useRef(null)
  const step = result ? 2 : preview ? 1 : 0

  const check = useMutation({
    mutationFn: (f) => importStudents(f, { preview: true }),
    onSuccess: (data) => setPreview(data),
    onError: (error) => {
      setFileError(describeError(error, 'This file couldn’t be checked.'))
      toast.error({ key: 'import', title: 'Couldn’t read the file', message: describeError(error) })
    },
  })
  const save = useMutation({
    mutationFn: (f) => importStudents(f, { preview: false }),
    onSuccess: (batch) => {
      setResult(batch)
      queryClient.invalidateQueries({ queryKey: ['students'] })
      queryClient.invalidateQueries({ queryKey: ['students-summary'] })
      queryClient.invalidateQueries({ queryKey: ['imports'] })
      toast.success({ key: 'import', title: `${plural(batch.saved_count, 'student')} imported`, message: batch.rejected_count ? `${batch.rejected_count} row(s) were not saved.` : 'Every row was saved.' })
    },
    onError: (error) => toast.error({ key: 'import', title: 'Import failed', message: describeError(error) }),
  })

  const pick = (f) => {
    setFileError(null)
    setPreview(null)
    if (!f) return
    const lower = f.name.toLowerCase()
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      setFileError('Choose a .csv or .xlsx file.')
      return
    }
    if (f.size > MAX_BYTES) {
      setFileError('This file is larger than 2 MB. Split it into smaller files.')
      return
    }
    setFile(f)
    check.mutate(f)
  }

  const restart = () => {
    setFile(null)
    setPreview(null)
    setResult(null)
    setFileError(null)
  }

  const getTemplate = async () => {
    if (templateLoading) return
    setTemplateLoading(true)
    try {
      await downloadFile('/registrar/students/template.csv', {}, 'cleartrack-students-template.csv')
    } catch (error) {
      toast.error({ key: 'template', title: 'Couldn’t download the template', message: describeError(error) })
    } finally {
      setTemplateLoading(false)
    }
  }

  return (
    <Page width="form">
      <PageHeader
        back="/registrar/students"
        eyebrow="Students"
        title="Import students"
        description="Add many students at once from a CSV or Excel file."
        action={
          <Link to="/registrar/imports" className={btn.outline}>
            <FolderClock className="size-4" aria-hidden /> Import history
          </Link>
        }
      />

      <ol className="flex items-center gap-2" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === step ? 'step' : undefined}>
            <span className="h-1.5 overflow-hidden rounded-full bg-line">
              <motion.span className="block h-full origin-left rounded-full bg-ocean" initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={{ duration: 0.25, ease }} />
            </span>
            <span className={cn('text-xs font-semibold', i === step ? 'text-navy' : 'text-slate')}>
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        {step === 0 && (
          <motion.div key="upload" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="space-y-5">
            <SectionCard title="1. Get the template" icon={FileSpreadsheet} description="Columns: student_id, last_name, first_name, email, program, category">
              <p className="text-sm text-slate">
                Fill one student per row. Category is <strong className="text-ink">Graduating</strong> or <strong className="text-ink">Transferring</strong>. Excel files (.xlsx) work too; only the first sheet is read.
              </p>
              <LoadingButton variant="outline" className="mt-4" icon={Download} loading={templateLoading} loadingText="Downloading…" onClick={getTemplate}>
                Download template (CSV)
              </LoadingButton>
            </SectionCard>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                pick(e.dataTransfer.files?.[0])
              }}
              className={cn(
                'flex flex-col items-center rounded-2xl border-2 border-dashed bg-white p-8 text-center transition-colors',
                dragging ? 'border-ocean bg-ocean-tint' : fileError ? 'border-rejected/50' : 'border-line',
              )}
            >
              <span className="grid size-14 place-items-center rounded-2xl bg-ocean-tint text-ocean">
                <Upload className="size-7" aria-hidden />
              </span>
              <p className="mt-4 font-bold text-navy">2. Upload your file</p>
              <p className="mt-1 text-sm text-slate">
                <span className="hidden md:inline">Drag it here, or </span>choose a .csv or .xlsx file (max 2 MB).
              </p>
              <LoadingButton className="mt-5" icon={Upload} loading={check.isPending} loadingText="Checking rows…" onClick={() => inputRef.current?.click()}>
                Choose file
              </LoadingButton>
              {file && check.isPending && <p className="mt-3 text-sm text-slate">{file.name}</p>}
              <div aria-live="polite">
                {fileError && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-danger-tint p-3 text-left text-sm font-medium text-red-700">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {fileError}
                  </p>
                )}
              </div>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  pick(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
          </motion.div>
        )}

        {step === 1 && preview && (
          <motion.div key="preview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <Count label="Rows" value={preview.total_rows} tone="text-navy" />
              <Count label="Will be saved" value={preview.valid_count} tone="text-green-700" icon={CheckCircle2} />
              <Count label="Will be rejected" value={preview.rejected_count} tone="text-red-700" icon={XCircle} />
            </div>
            <PreviewRows rows={preview.rows} fileName={preview.file_name} />
            <div className={cn(card, 'sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 flex flex-wrap gap-2 p-3 md:bottom-4')}>
              <button type="button" className={cn(btn.outline, 'flex-1 sm:flex-none')} onClick={restart} disabled={save.isPending}>
                <RotateCcw className="size-4" aria-hidden /> Choose another file
              </button>
              <LoadingButton
                className="flex-1 sm:ml-auto sm:flex-none"
                icon={CheckCircle2}
                loading={save.isPending}
                loadingText="Importing…"
                disabled={preview.valid_count === 0}
                onClick={() => !save.isPending && save.mutate(file)}
              >
                {preview.valid_count ? `Import ${plural(preview.valid_count, 'student')}` : 'Nothing to import'}
              </LoadingButton>
            </div>
          </motion.div>
        )}

        {step === 2 && result && (
          <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-5">
            <section className={cn(card, 'p-6 text-center')}>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-approved/12 text-green-700">
                <CheckCircle2 className="size-7" aria-hidden />
              </span>
              <h2 className="mt-4 text-xl font-bold text-navy">{plural(result.saved_count, 'student')} added</h2>
              <p className="mt-1 text-slate">
                {result.rejected_count
                  ? `${plural(result.rejected_count, 'row')} were not saved. Export them, fix the reasons, and upload that file again.`
                  : 'Every row was valid. The students can now activate their accounts.'}
              </p>
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                {result.rejected_count > 0 && <ExportRejected batch={result} />}
                <Link to="/registrar/students" className={btn.outline}>
                  View roster
                </Link>
                <button type="button" className={btn.ghost} onClick={restart}>
                  Import another file
                </button>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </Page>
  )
}

function Count({ label, value, tone, icon: Icon }) {
  return (
    <div className={cn(card, 'p-4')}>
      <p className={cn('flex items-center gap-1.5 text-2xl font-extrabold tabular-nums', tone)}>
        {Icon && <Icon className="size-5" aria-hidden />}
        {value}
      </p>
      <p className="text-sm font-medium text-slate">{label}</p>
    </div>
  )
}

/** Rejected rows first, each with its reasons. Cards (works at every width, no sideways scroll). */
export function PreviewRows({ rows, fileName }) {
  const [showValid, setShowValid] = useState(false)
  const rejected = rows.filter((r) => r.reasons.length)
  const valid = rows.filter((r) => !r.reasons.length)
  const shown = showValid ? [...rejected, ...valid] : rejected
  return (
    <SectionCard
      title={rejected.length ? 'Rows with problems' : 'All rows look good'}
      description={fileName}
      icon={rejected.length ? XCircle : CheckCircle2}
      action={
        valid.length > 0 && rejected.length > 0 ? (
          <button type="button" onClick={() => setShowValid((v) => !v)} className="h-10 rounded-full px-3 text-sm font-semibold text-ocean hover:bg-accent">
            {showValid ? 'Hide valid rows' : `Show valid rows (${valid.length})`}
          </button>
        ) : null
      }
    >
      {shown.length === 0 ? (
        <p className="text-sm text-slate">{plural(valid.length, 'row')} will be saved. Nothing was rejected.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((r) => (
            <li key={r.row_number} className="py-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="rounded-md bg-surface px-2 py-0.5 text-xs font-bold text-slate tabular-nums">Row {r.row_number}</span>
                <span className="font-semibold text-navy">
                  {[r.data.first_name, r.data.last_name].filter(Boolean).join(' ') || '(no name)'}
                </span>
                <span className="text-sm text-slate">{r.data.student_id || '(no ID)'}</span>
              </div>
              <p className="mt-0.5 text-sm break-all text-slate">{r.data.email}</p>
              {r.reasons.length ? (
                <ul className="mt-1.5 space-y-1">
                  {r.reasons.map((reason) => (
                    <li key={reason} className="flex items-start gap-1.5 text-sm text-red-700">
                      <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {reason}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-green-700">
                  <CheckCircle2 className="size-4" aria-hidden /> Ready to save
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

export function ExportRejected({ batch, variant = 'gold' }) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const run = async () => {
    if (loading) return
    setLoading(true)
    try {
      await downloadFile(`/registrar/imports/${batch.id}/rejected.csv`, {}, 'rejected-rows.csv')
      toast.success({ key: 'export-rejected', title: 'Rejected rows downloaded', message: 'Fix each row using the “reason” column, then import it again.' })
    } catch (error) {
      toast.error({ key: 'export-rejected', title: 'Couldn’t export', message: describeError(error) })
    } finally {
      setLoading(false)
    }
  }
  return (
    <LoadingButton variant={variant} icon={Download} loading={loading} loadingText="Exporting…" onClick={run}>
      Export rejected rows (CSV)
    </LoadingButton>
  )
}
