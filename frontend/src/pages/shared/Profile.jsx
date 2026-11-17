import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Camera, CircleHelp, Clock, IdCard, KeyRound, Lock, Mail, MailCheck, Pencil, Save, ShieldCheck, UserPen, X } from 'lucide-react'
import { cancelEmailChange, changeMyEmailNow, requestEmailChange, updateMyName } from '@/api/auth'
import { Avatar } from '@/components/common/Brand'
import { PasswordField, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { ConfirmDialog, Dialog, Sheet } from '@/components/common/Overlay'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import AvatarEditor from '@/components/profile/AvatarEditor'
import { site } from '@/config/site'
import { useAuth } from '@/hooks/useAuth'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { fadeUp } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * My profile (both roles).
 *
 *   Everyone can edit:   first name, last name, photo, password (Settings)
 *   Email:               registrar → changes now, after typing the current password
 *                        student   → a confirmation link goes to the NEW address; the email
 *                                    changes only after it's opened ("Pending change" until then)
 *   Never editable here: Student ID, program, category, role (set by the Registrar's Office;
 *                        the server ignores them even if someone sends them)
 */

const NAME_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ .'-]{0,49}$/

function checkName(value, label) {
  const v = value.trim().replace(/\s+/g, ' ')
  if (!v) return `Enter your ${label}.`
  if (v.length > 50) return 'Keep it under 50 characters.'
  if (!NAME_RE.test(v)) return 'Use letters, spaces, hyphens, apostrophes and periods only.'
  return null
}

export default function Profile() {
  const { user } = useAuth()
  const isStudent = user.role === 'STUDENT'
  const base = isStudent ? '/student' : '/registrar'
  const [photo, setPhoto] = useState(false)
  const [editing, setEditing] = useState(false)

  return (
    <Page width="form">
      <PageHeader eyebrow="Account" title="My" highlight="profile" />

      <motion.section variants={fadeUp} initial="hidden" animate="show" className={cn(card, 'flex flex-col items-center p-6 text-center sm:flex-row sm:text-left')}>
        {/* Tap the photo (or the camera badge) to change it */}
        <button
          type="button"
          onClick={() => setPhoto(true)}
          className="group relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-4 focus-visible:outline-none"
          aria-label={user.avatar_url ? 'Change profile photo' : 'Add a profile photo'}
        >
          <Avatar name={user.full_name} src={user.avatar_url} className="size-24 text-3xl transition-transform duration-200 group-hover:scale-[1.03] group-active:scale-95" />
          <span className="absolute -right-0.5 -bottom-0.5 grid size-9 place-items-center rounded-full bg-gold text-navy shadow-soft ring-4 ring-white">
            <Camera className="size-4" aria-hidden />
          </span>
        </button>
        <div className="mt-4 min-w-0 sm:mt-0 sm:ml-6">
          <h2 className="truncate text-xl font-extrabold text-navy">{user.has_name ? user.full_name : user.role_label}</h2>
          <p className="truncate text-slate">{isStudent ? user.student_id : user.email}</p>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-ocean-tint px-3 py-1 text-sm font-semibold text-ocean">
            <ShieldCheck className="size-4" aria-hidden />
            {user.role_label}
          </span>
        </div>
      </motion.section>

      {!user.has_name && !editing && (
        <div className="flex flex-col gap-3 rounded-2xl border border-gold/50 bg-gold/10 p-4 sm:flex-row sm:items-center">
          <UserPen className="size-6 shrink-0 text-gold-ink" aria-hidden />
          <p className="flex-1 text-sm text-ink">
            <strong className="text-navy">Add your name.</strong> It’s shown in the menu and on everything you do in ClearTrack.
          </p>
          <button type="button" className={cn(btn.gold, 'h-11 px-5 text-sm')} onClick={() => setEditing(true)}>
            Add name
          </button>
        </div>
      )}

      {editing ? <EditCard onDone={() => setEditing(false)} /> : <DetailsCard onEdit={() => setEditing(true)} />}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to={`${base}/settings`} className={btn.outline}>
          <KeyRound className="size-4" aria-hidden /> Change password
        </Link>
        {isStudent && (
          <Link to="/student/help" className={btn.ghost}>
            <CircleHelp className="size-4" aria-hidden /> Help & contacts
          </Link>
        )}
      </div>

      <AvatarEditor open={photo} onClose={() => setPhoto(false)} />
    </Page>
  )
}

/** Read-only view with an "Edit profile" button in the header. */
function DetailsCard({ onEdit }) {
  const { user } = useAuth()
  const isStudent = user.role === 'STUDENT'
  return (
    <SectionCard
      title={isStudent ? 'School record' : 'Account details'}
      icon={IdCard}
      action={
        <button type="button" onClick={onEdit} className={cn(btn.outline, 'h-10 px-4 text-sm')}>
          <Pencil className="size-4" aria-hidden /> Edit profile
        </button>
      }
    >
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Row label="First name" value={user.first_name || '—'} />
        <Row label="Last name" value={user.last_name || '—'} />
        <Row label="Email" wide value={<EmailValue user={user} />} />
        {isStudent && <Row label="Student ID" value={user.student_id} locked />}
        {isStudent && <Row label="Program" value={user.program || '—'} locked />}
        <Row label="Role" value={user.role_label} locked />
        <Row label="Last login" value={user.last_login ? formatDateTime(user.last_login) : '—'} />
      </dl>
      {isStudent && <LockedNote />}
    </SectionCard>
  )
}

function Row({ label, value, locked, wide }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="flex items-center gap-1 text-xs font-bold tracking-wide text-slate uppercase">
        {label}
        {locked && <Lock className="size-3" aria-label="Locked" />}
      </dt>
      <dd className="mt-1 break-words text-ink">{value}</dd>
    </div>
  )
}

function LockedNote() {
  return (
    <p className="mt-5 flex gap-2 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
      Student ID, program and role are set by the {site.office}. Ask them to correct it.
    </p>
  )
}

function EmailValue({ user }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {user.email}
      {user.pending_email && (
        <span className="inline-flex items-center gap-1 rounded-full bg-pending/15 px-2 py-0.5 text-xs font-semibold text-amber-800">
          <Clock className="size-3.5" aria-hidden /> Pending: {user.pending_email}
        </span>
      )}
    </span>
  )
}

/** Edit mode, in place. Saves the name; an email change goes through its own confirm step. */
function EditCard({ onDone }) {
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const isStudent = user.role === 'STUDENT'
  const [form, setForm] = useState({ first_name: user.first_name, last_name: user.last_name, email: user.email })
  const [touched, setTouched] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [emailStep, setEmailStep] = useState(null) // { email } while asking for the password
  const [discard, setDiscard] = useState(false)

  const dirty = form.first_name !== user.first_name || form.last_name !== user.last_name || form.email.trim().toLowerCase() !== user.email
  const errors = {
    first_name: checkName(form.first_name, 'first name'),
    last_name: checkName(form.last_name, 'last name'),
    email: !form.email.trim() ? 'Enter your email.' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? 'Enter a valid email, e.g. juan@example.com.' : null,
  }
  const show = (key) => (submitted || touched[key] ? errors[key] : undefined)

  // warn before closing the tab with unsaved changes; Escape = cancel
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])

  const cancel = () => (dirty ? setDiscard(true) : onDone())

  const save = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (saving || errors.first_name || errors.last_name || errors.email) return
    const nameChanged = form.first_name.trim() !== user.first_name || form.last_name.trim() !== user.last_name
    const newEmail = form.email.trim().toLowerCase()
    setSaving(true)
    try {
      if (nameChanged) {
        updateUser(await updateMyName({ first_name: form.first_name, last_name: form.last_name }))
        toast.success({ key: 'profile', title: 'Profile updated', message: 'Your name is updated everywhere.' })
      }
      if (newEmail !== user.email) setEmailStep({ email: newEmail }) // ask for the password next
      else onDone()
    } catch (error) {
      toast.error({ key: 'profile', title: 'Couldn’t save', message: describeError(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard title="Edit profile" icon={UserPen}>
      <form noValidate onSubmit={save} onKeyDown={(e) => e.key === 'Escape' && cancel()} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <TextField id="p-first" label="First name" required autoComplete="given-name" maxLength={50} value={form.first_name}
            onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} onBlur={() => setTouched((t) => ({ ...t, first_name: true }))} error={show('first_name')} />
          <TextField id="p-last" label="Last name" required autoComplete="family-name" maxLength={50} value={form.last_name}
            onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} onBlur={() => setTouched((t) => ({ ...t, last_name: true }))} error={show('last_name')} />
        </div>
        <TextField id="p-email" type="email" label="Email" required autoComplete="email" icon={Mail} value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} onBlur={() => setTouched((t) => ({ ...t, email: true }))} error={show('email')}
          hint={isStudent ? 'If you change it, we’ll send a confirmation link to the new address first.' : 'You’ll confirm with your current password.'} />
        {user.pending_email && <PendingEmail />}

        {isStudent && (
          <dl className="grid grid-cols-1 gap-4 rounded-2xl bg-surface p-4 sm:grid-cols-2">
            <Row label="Student ID" value={user.student_id} locked />
            <Row label="Program" value={user.program || '—'} locked />
            <p className="text-sm text-slate sm:col-span-2">Set by the {site.office}. Ask them to correct it.</p>
          </dl>
        )}

        <div aria-live="polite" className="sr-only">
          {submitted && (errors.first_name || errors.last_name || errors.email) ? 'Please fix the highlighted fields.' : ''}
        </div>

        {/* sticky on phones so the keyboard never hides Save */}
        <div className="sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-20 -mx-4 flex gap-2 border-t border-line bg-white px-4 pt-4 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:pt-0">
          <button type="button" className={cn(btn.ghost, 'flex-1 sm:flex-none')} onClick={cancel} disabled={saving}>
            <X className="size-4" aria-hidden /> Cancel
          </button>
          <LoadingButton type="submit" className="flex-1 sm:ml-auto sm:flex-none" icon={Save} loading={saving} loadingText="Saving…">
            Save changes
          </LoadingButton>
        </div>
      </form>

      <EmailStep
        open={emailStep !== null}
        email={emailStep?.email}
        onClose={() => setEmailStep(null)}
        onDone={() => {
          setEmailStep(null)
          onDone()
        }}
      />
      <ConfirmDialog
        open={discard}
        onClose={() => setDiscard(false)}
        onConfirm={() => {
          setDiscard(false)
          onDone()
        }}
        tone="danger"
        title="Discard your changes?"
        description="What you typed will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
      />
    </SectionCard>
  )
}

/** Student: there's a change waiting for the link. Resend or cancel it. */
function PendingEmail() {
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const cancel = async () => {
    if (busy) return
    setBusy(true)
    try {
      updateUser(await cancelEmailChange())
      toast.success({ key: 'email-pending', title: 'Email change cancelled', message: `Your email stays ${user.email}.` })
    } catch (error) {
      toast.error({ key: 'email-pending', title: 'Couldn’t cancel', message: describeError(error) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-pending/12 p-3 text-sm text-amber-900 sm:flex-row sm:items-center">
      <MailCheck className="size-5 shrink-0" aria-hidden />
      <p className="flex-1">
        Waiting for you to confirm <strong>{user.pending_email}</strong>. Open the link we emailed there (check spam too).
      </p>
      <LoadingButton variant="ghost" className="h-10 px-3 text-sm" loading={busy} loadingText="Cancelling…" onClick={cancel}>
        Cancel change
      </LoadingButton>
    </div>
  )
}

/**
 * Asks for the current password, then:
 *   registrar → the email changes now
 *   student   → a confirmation link goes to the new address
 * Bottom sheet on phones, centered dialog on larger screens.
 */
function EmailStep({ open, email, onClose, onDone }) {
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const isStudent = user.role === 'STUDENT'
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(null)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setPassword('')
      setError(null)
      setSent(null)
    }
  }

  const submit = async (e) => {
    e?.preventDefault()
    if (busy) return
    if (!password) {
      setError('Enter your current password.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (isStudent) {
        const res = await requestEmailChange({ new_email: email, current_password: password })
        updateUser({ ...user, pending_email: res.pending_email })
        setSent(res.detail)
      } else {
        updateUser(await changeMyEmailNow({ new_email: email, current_password: password }))
        toast.success({ key: 'email', title: 'Email changed', message: `We told your old address about the change. Other devices were signed out.` })
        onDone()
      }
    } catch (err) {
      const data = err?.response?.data
      const fieldMsg = data?.current_password?.[0] ?? data?.new_email?.[0]
      setError(fieldMsg ?? describeError(err))
    } finally {
      setBusy(false)
    }
  }

  const body = sent ? (
    <div className="text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-approved/12 text-green-700">
        <MailCheck className="size-7" aria-hidden />
      </span>
      <p className="mt-4 text-ink">{sent}</p>
      <p className="mt-2 text-sm text-slate">Until then, keep using {user.email}. The link expires in 30 minutes.</p>
      <button type="button" className={cn(btn.gold, 'mt-6 w-full')} onClick={onDone}>
        Got it
      </button>
    </div>
  ) : (
    <form noValidate onSubmit={submit}>
      <p className="text-sm text-slate">
        New email: <strong className="break-all text-ink">{email}</strong>
      </p>
      <PasswordField id="email-pass" className="mt-4" label="Current password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error ?? undefined} data-autofocus />
      <LoadingButton type="submit" className="mt-6 w-full" icon={isStudent ? MailCheck : Save} loading={busy} loadingText={isStudent ? 'Sending link…' : 'Saving…'}>
        {isStudent ? 'Send confirmation link' : 'Change email'}
      </LoadingButton>
    </form>
  )
  const props = {
    open,
    onClose: busy ? () => {} : onClose,
    dismissible: !busy,
    icon: Mail,
    title: sent ? 'Check your new inbox' : 'Confirm your new email',
    description: sent ? undefined : 'For your security, enter your current password.',
  }
  return isDesktop ? <Dialog {...props}>{body}</Dialog> : <Sheet {...props}>{body}</Sheet>
}
