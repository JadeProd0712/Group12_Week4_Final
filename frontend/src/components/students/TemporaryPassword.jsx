import { useState } from 'react'
import { Check, Copy, KeyRound, ShieldAlert } from 'lucide-react'
import { issueTemporaryPassword } from '@/api/clearance'
import { PasswordField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { Dialog } from '@/components/common/Overlay'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { btn } from '@/lib/styles'

/**
 * Registrar → Student record → "New password".
 * Step 1: confirm with YOUR password (and check the student's ID in person first).
 * Step 2: the temporary password is shown ONCE, with Copy. It's dropped from memory on Done.
 * The student must choose their own password at the next login.
 */
export default function TemporaryPassword({ open, student, onClose }) {
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [temp, setTemp] = useState(null)
  const [copied, setCopied] = useState(false)

  const close = () => {
    if (busy) return
    setPassword('')
    setError(null)
    setTemp(null) // forget it
    setCopied(false)
    onClose()
  }

  const create = async (e) => {
    e.preventDefault()
    if (busy) return
    if (!password) {
      setError('Enter your password.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await issueTemporaryPassword(student.id, password)
      setPassword('')
      setTemp(res.temporary_password)
    } catch (err) {
      const data = err?.response?.data
      setError(data?.current_password?.[0] ?? describeError(err))
      if (!data?.current_password) toast.error({ key: 'temp-pw', title: 'Couldn’t create a temporary password', message: describeError(err) })
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(temp)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false) // clipboard blocked: the registrar can still read it out
    }
  }

  if (temp) {
    return (
      <Dialog
        open={open}
        onClose={close}
        icon={KeyRound}
        tone="success"
        title="Temporary password created"
        description={`For ${student.full_name}. They’ll choose their own password when they log in.`}
        footer={
          <button type="button" className={btn.gold} onClick={close}>
            Done
          </button>
        }
      >
        <div className="rounded-2xl border-2 border-dashed border-ocean/40 bg-ocean-tint p-4 text-center">
          <p className="font-mono text-2xl font-bold tracking-[0.12em] break-all text-navy select-all" aria-label={`Temporary password: ${temp.split('').join(' ')}`}>
            {temp}
          </p>
          <button type="button" onClick={copy} className={`${btn.outline} mt-3 h-11 px-4 text-sm`} aria-live="polite">
            {copied ? <Check className="size-4 text-green-700" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="mt-4 flex gap-2 rounded-xl bg-pending/12 p-3 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Shown once. Give it to the student in person, not by chat or text. Their old sessions were signed out.
        </p>
      </Dialog>
    )
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!busy}
      icon={KeyRound}
      title={`New password for ${student.full_name}?`}
      description="Create a temporary password. They must change it at their next login. Check their school ID in person first."
    >
      <form noValidate onSubmit={create}>
        <PasswordField id="registrar-password" label="Your password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error ?? undefined} hint="To confirm it’s really you." data-autofocus />
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={btn.outline} onClick={close} disabled={busy}>
            Cancel
          </button>
          <LoadingButton type="submit" icon={KeyRound} loading={busy} loadingText="Creating…">
            Create temporary password
          </LoadingButton>
        </div>
      </form>
    </Dialog>
  )
}
