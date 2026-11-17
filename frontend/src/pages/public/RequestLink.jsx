import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import { z } from 'zod'
import { KeyRound, MailCheck, Send, UserCheck } from 'lucide-react'
import { requestActivation, requestPasswordReset } from '@/api/auth'
import AuthLayout, { AskRegistrar } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { Dialog } from '@/components/common/Overlay'
import { STUDENT_ID_EXAMPLE, normalizeIdentifier } from '@/config/studentId'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { fadeUp } from '@/lib/motion'
import { btn } from '@/lib/styles'

/*
 * Activate your account  (/activate)          → Student ID only
 * Forgot password        (/forgot-password)   → Student ID or email
 *
 * ONE mechanism: the server emails a one-time link to the email ON FILE (never to an address
 * typed here). The answer is ALWAYS the same notice, found or not, so nobody can use this page
 * to test which Student IDs exist. That is also why we don't show the masked email here.
 */

const COOLDOWN = 60 // seconds before "Send again" works

const MODES = {
  activate: {
    title: 'Activate your account',
    panelTitle: 'Your account is ready. Set your password to start.',
    panelText: 'The Registrar’s Office already added you to ClearTrack. Activate once, then log in any time.',
    intro: 'Enter your Student ID. We’ll email an activation link to the school email on file.',
    label: 'Student ID',
    placeholder: `e.g. ${STUDENT_ID_EXAMPLE}`,
    hint: 'Printed on your school ID and registration form.',
    empty: 'Enter your Student ID.',
    button: 'Send activation link',
    icon: UserCheck,
    send: (value) => requestActivation(value),
    steps: ['Enter your Student ID', 'Open the email we send you', 'Create your password'],
  },
  reset: {
    title: 'Forgot your password?',
    panelTitle: 'Locked out? We’ll get you back in.',
    panelText: 'Reset links are sent only to the email the school has on file.',
    intro: 'Enter your Student ID or email. If it’s in our records, we’ll email you a link to set a new password.',
    label: 'Student ID or email',
    placeholder: `e.g. ${STUDENT_ID_EXAMPLE}`,
    hint: 'The link works once and expires in 45 minutes.',
    empty: 'Enter your Student ID or email.',
    button: 'Send reset link',
    icon: KeyRound,
    send: (value) => requestPasswordReset(value),
    steps: ['Enter your Student ID or email', 'Open the email we send you', 'Set a new password'],
  },
}

export default function RequestLink({ mode = 'activate' }) {
  const m = MODES[mode]
  const toast = useToast()
  const [notice, setNotice] = useState(null) // server message shown in the success dialog
  const [cooldown, setCooldown] = useState(0)
  const schema = z.object({ value: z.string().trim().min(1, m.empty).max(254) })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { value: '' },
  })

  // countdown for the resend button
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const onSubmit = async ({ value }) => {
    if (cooldown > 0) return
    try {
      const data = await m.send(normalizeIdentifier(value))
      setNotice(data.detail)
      setCooldown(COOLDOWN)
      toast.success({ key: 'account-link', title: 'Check your email', message: 'If your details match our records, a link is on its way.' })
    } catch (error) {
      toast.error({ key: 'account-link', title: 'Couldn’t send the link', message: describeError(error) })
    }
  }

  return (
    <AuthLayout title={m.title} panelTitle={m.panelTitle} panelText={m.panelText}>
      <motion.div variants={fadeUp}>
        <span className="grid size-14 place-items-center rounded-2xl bg-ocean-tint text-ocean">
          <m.icon className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl font-extrabold tracking-[-0.01em] text-navy">{m.title}</h1>
        <p className="mt-2 text-slate">{m.intro}</p>
      </motion.div>

      <motion.ol variants={fadeUp} className="mt-6 grid grid-cols-3 gap-2" aria-label="How it works">
        {m.steps.map((step, i) => (
          <li key={step} className="rounded-xl bg-white p-3 text-xs font-semibold text-navy ring-1 ring-line">
            <span className="mb-1 grid size-6 place-items-center rounded-full bg-navy text-[11px] font-bold text-white">{i + 1}</span>
            {step}
          </li>
        ))}
      </motion.ol>

      <motion.form variants={fadeUp} noValidate onSubmit={handleSubmit(onSubmit)} className="mt-6 rounded-3xl border border-line bg-white p-5 shadow-soft sm:p-7">
        <TextField
          id="identifier"
          label={m.label}
          placeholder={m.placeholder}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          hint={m.hint}
          error={errors.value?.message}
          {...register('value')}
        />
        <LoadingButton type="submit" icon={Send} loading={isSubmitting} loadingText="Sending…" disabled={cooldown > 0} className="mt-6 w-full">
          {cooldown > 0 ? `Send again in ${cooldown}s` : m.button}
        </LoadingButton>
      </motion.form>

      <motion.div variants={fadeUp}>
        <AskRegistrar className="mt-6" />
        <p className="mt-6 text-center text-slate">
          {mode === 'activate' ? (
            <>
              Already activated?{' '}
              <Link to="/login" className="font-semibold text-ocean hover:underline">
                Log in
              </Link>
            </>
          ) : (
            <>
              First time here?{' '}
              <Link to="/activate" className="font-semibold text-ocean hover:underline">
                Activate your account
              </Link>
            </>
          )}
        </p>
      </motion.div>

      {/* Success notice: a dialog (not only a toast) so it can't vanish before it's read */}
      <Dialog
        open={notice !== null}
        onClose={() => setNotice(null)}
        icon={MailCheck}
        tone="success"
        title="Check your email"
        description={notice ?? ''}
        footer={
          <>
            <button type="button" className={btn.outline} onClick={() => setNotice(null)}>
              Close
            </button>
            <Link to="/login" className={btn.gold}>
              Go to log in
            </Link>
          </>
        }
      >
        <ul className="space-y-1.5 text-sm text-slate">
          <li>· The email comes from ClearTrack. Check Spam or Promotions too.</li>
          <li>· The link works once. {mode === 'activate' ? 'It expires in 48 hours.' : 'It expires in 45 minutes.'}</li>
          <li>· Nothing after a few minutes? Ask the Registrar’s Office to check your email on file.</li>
        </ul>
      </Dialog>
    </AuthLayout>
  )
}
