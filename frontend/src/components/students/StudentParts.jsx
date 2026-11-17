import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { Ban, CheckCircle2, Mail, Save, UserPlus } from 'lucide-react'
import { createStudent, sendStudentLink, setStudentEnabled, updateStudent } from '@/api/clearance'
import { SelectField, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { ConfirmDialog, Sheet } from '@/components/common/Overlay'
import { CATEGORIES } from '@/config/status'
import { STUDENT_ID_EXAMPLE, STUDENT_ID_PATTERN } from '@/config/studentId'
import { useToast } from '@/hooks/useToast'
import { applyFieldErrors, describeError } from '@/lib/errors'

/*
 * Pieces shared by the Students list and the Student record page:
 *   StudentFormSheet  — add or edit one student (inline validation; the server checks again)
 *   useStudentActions — send activation/reset link, disable/enable (with confirm)
 */

const schema = z.object({
  student_id: z.string().trim().min(1, 'Enter the Student ID.').regex(STUDENT_ID_PATTERN, `Use the format ${STUDENT_ID_EXAMPLE}.`),
  first_name: z.string().trim().min(1, 'Enter the first name.').max(150),
  last_name: z.string().trim().min(1, 'Enter the last name.').max(150),
  email: z.string().trim().min(1, 'Enter the email.').email('Enter a valid email, e.g. juan@example.com.'),
  program: z.string().trim().min(1, 'Enter the program, e.g. BS Information Technology.').max(120),
  category: z.enum(['GRADUATING', 'TRANSFERRING'], { message: 'Choose Graduating or Transferring.' }),
})
const FIELDS = Object.keys(schema.shape)

const empty = { student_id: '', first_name: '', last_name: '', email: '', program: '', category: '' }

export function StudentFormSheet({ open, onClose, student, onSaved }) {
  const editing = Boolean(student)
  const toast = useToast()
  const queryClient = useQueryClient()
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty } } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: empty,
  })
  // Fill the form each time the sheet opens (adjusting state during render, no effect needed)
  const [prevOpen, setPrevOpen] = useState(false)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) reset(student ? FIELDS.reduce((o, k) => ({ ...o, [k]: student[k] ?? '' }), {}) : empty)
  }

  const save = useMutation({
    mutationFn: (values) => (editing ? updateStudent(student.id, values) : createStudent(values)),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['students'] })
      queryClient.invalidateQueries({ queryKey: ['students-summary'] })
      queryClient.setQueryData(['student', String(saved.id)], saved)
      toast.success({
        key: 'student-save',
        title: editing ? 'Student updated' : 'Student added',
        message: editing ? saved.full_name : `${saved.full_name} can now activate with ${saved.student_id}.`,
      })
      onSaved?.(saved)
      onClose()
    },
    onError: (error) => {
      applyFieldErrors(error, setError, FIELDS)
      toast.error({ key: 'student-save', title: 'Couldn’t save', message: describeError(error, 'Check the highlighted fields.') })
    },
  })

  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const close = () => {
    if (save.isPending) return
    if (isDirty) setConfirmDiscard(true) // unsaved changes: ask first
    else onClose()
  }

  return (
    <>
    <ConfirmDialog
      open={confirmDiscard}
      onClose={() => setConfirmDiscard(false)}
      onConfirm={() => {
        setConfirmDiscard(false)
        onClose()
      }}
      tone="danger"
      title="Discard your changes?"
      description="What you typed in this form will be lost."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
    />
    <Sheet
      open={open}
      onClose={close}
      dismissible={!save.isPending}
      icon={editing ? Save : UserPlus}
      title={editing ? 'Edit student' : 'Add a student'}
      description={editing ? student.full_name : 'They’ll activate their account with this Student ID.'}
      footer={
        <LoadingButton
          type="submit"
          form="student-form"
          className="w-full"
          icon={editing ? Save : UserPlus}
          loading={save.isPending}
          loadingText="Saving…"
        >
          {editing ? 'Save changes' : 'Add student'}
        </LoadingButton>
      }
    >
      <form id="student-form" noValidate onSubmit={handleSubmit((v) => !save.isPending && save.mutate(v))} className="space-y-5">
        <TextField id="s-id" label="Student ID" required placeholder={STUDENT_ID_EXAMPLE} autoCapitalize="characters" hint={`Format: ${STUDENT_ID_EXAMPLE}`} error={errors.student_id?.message} {...register('student_id')} />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <TextField id="s-first" label="First name" required autoComplete="off" error={errors.first_name?.message} {...register('first_name')} />
          <TextField id="s-last" label="Last name" required autoComplete="off" error={errors.last_name?.message} {...register('last_name')} />
        </div>
        <TextField id="s-email" type="email" label="Email" required hint="Activation and reset links are sent here." error={errors.email?.message} {...register('email')} />
        <TextField id="s-program" label="Program" required placeholder="BS Information Technology" error={errors.program?.message} {...register('program')} />
        <SelectField
          id="s-category"
          label="Category"
          required
          placeholder="Choose…"
          hint="Default for their requests. They can change it on each request."
          options={Object.entries(CATEGORIES).map(([value, label]) => ({ value, label }))}
          error={errors.category?.message}
          {...register('category')}
        />
      </form>
    </Sheet>
    </>
  )
}

/** Send link + disable/enable, with confirm dialogs. Returns { openLink, openToggle, dialogs }. */
export function useStudentActions() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [target, setTarget] = useState(null) // { student, kind: 'link' | 'toggle' }

  const done = (saved) => {
    queryClient.invalidateQueries({ queryKey: ['students'] })
    queryClient.invalidateQueries({ queryKey: ['students-summary'] })
    if (saved?.id) queryClient.setQueryData(['student', String(saved.id)], saved)
    setTarget(null)
  }

  const link = useMutation({
    mutationFn: (s) => sendStudentLink(s.id),
    onSuccess: (data) => {
      toast.success({ key: 'send-link', title: data.kind === 'activation' ? 'Activation link sent' : 'Reset link sent', message: data.detail })
      setTarget(null)
    },
    onError: (error) => toast.error({ key: 'send-link', title: 'Couldn’t send the link', message: describeError(error) }),
  })
  const toggle = useMutation({
    mutationFn: (s) => setStudentEnabled(s.id, s.account_status === 'DISABLED'),
    onSuccess: (saved) => {
      toast.success({ key: 'toggle', title: saved.is_active ? 'Account enabled' : 'Account disabled', message: saved.full_name })
      done(saved)
    },
    onError: (error) => toast.error({ key: 'toggle', title: 'Couldn’t update the account', message: describeError(error) }),
  })

  const s = target?.student
  const disabling = s && s.account_status !== 'DISABLED'
  const dialogs = (
    <>
      <ConfirmDialog
        open={target?.kind === 'link'}
        onClose={() => !link.isPending && setTarget(null)}
        onConfirm={() => !link.isPending && link.mutate(s)}
        loading={link.isPending}
        icon={Mail}
        title={s?.account_status === 'NOT_ACTIVATED' ? 'Send activation link?' : 'Send password reset link?'}
        description={s ? `We’ll email a one-time link to ${s.email}. Older links stop working.` : ''}
        confirmLabel="Send link"
        loadingText="Sending…"
      />
      <ConfirmDialog
        open={target?.kind === 'toggle'}
        onClose={() => !toggle.isPending && setTarget(null)}
        onConfirm={() => !toggle.isPending && toggle.mutate(s)}
        loading={toggle.isPending}
        tone={disabling ? 'danger' : 'default'}
        icon={disabling ? Ban : CheckCircle2}
        title={disabling ? `Disable ${s?.full_name}?` : `Enable ${s?.full_name}?`}
        description={disabling ? 'They can’t log in until you enable the account again. They are signed out now.' : 'They can log in again.'}
        confirmLabel={disabling ? 'Disable account' : 'Enable account'}
        loadingText={disabling ? 'Disabling…' : 'Enabling…'}
      />
    </>
  )
  return {
    openLink: (student) => setTarget({ student, kind: 'link' }),
    openToggle: (student) => setTarget({ student, kind: 'toggle' }),
    dialogs,
  }
}
