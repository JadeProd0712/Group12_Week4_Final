import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { z } from 'zod'
import { CheckCircle2, KeyRound, LinkIcon, LogIn, ShieldCheck } from 'lucide-react'
import { checkLinkToken, setPasswordWithToken } from '@/api/auth'
import AuthLayout from '@/components/auth/AuthLayout'
import { PasswordField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import PasswordStrength, { PASSWORD_RULES } from '@/components/common/PasswordStrength'
import Skeleton from '@/components/common/Skeleton'
import { useToast } from '@/hooks/useToast'
import { applyFieldErrors, describeError } from '@/lib/errors'
import { fadeUp } from '@/lib/motion'
import { btn } from '@/lib/styles'

/*
 * /set-password?token=…  — the page the email button opens. Two modes, one page:
 *   activate → "Create your password"   (new account)
 *   reset    → "Set a new password"     (forgot password; other devices are signed out)
 *
 * Security: the token is read once, then removed from the address bar so it doesn't stay
 * in the browser history or get shared by copying the URL. The server stores only its hash.
 */

const schema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters.').refine((p) => PASSWORD_RULES.every((r) => r.test(p)), 'Meet all the password rules below.'),
    confirm_password: z.string().min(1, 'Type the password again.'),
  })
  .refine((v) => v.password === v.confirm_password, { path: ['confirm_password'], message: 'Passwords don’t match.' })

export default function SetPassword() {
  const [params] = useSearchParams()
  // keep the token in state, then clean the URL
  const [token] = useState(() => params.get('token') ?? '')
  useEffect(() => {
    if (params.get('token')) window.history.replaceState(null, '', '/set-password')
  }, [params])

  const check = useQuery({ queryKey: ['link-token', token], queryFn: () => checkLinkToken(token), enabled: Boolean(token), retry: false, staleTime: Infinity })
  const [done, setDone] = useState(null) // 'activate' | 'reset'

  const mode = check.data?.mode
  const title = done ? 'Password set' : mode === 'reset' ? 'Set a new password' : 'Create your password'

  return (
    <AuthLayout
      title={title}
      panelTitle={mode === 'reset' ? 'Choose a new password you haven’t used before.' : 'One last step to activate your account.'}
      panelText="Use at least 8 characters with letters and numbers. Never share your password, not even with the registrar."
    >
      {!token || check.isError ? (
        <InvalidLink />
      ) : check.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-14 w-14 rounded-2xl" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-72 w-full rounded-3xl" />
        </div>
      ) : done ? (
        <Success mode={done} />
      ) : (
        <PasswordForm token={token} mode={mode} firstName={check.data.first_name} onDone={setDone} />
      )}
    </AuthLayout>
  )
}

function PasswordForm({ token, mode, firstName, onDone }) {
  const toast = useToast()
  const [expired, setExpired] = useState(false)
  const { register, handleSubmit, watch, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { password: '', confirm_password: '' },
  })
  const password = watch('password')

  const onSubmit = async (values) => {
    try {
      await setPasswordWithToken({ token, ...values })
      toast.success({ key: 'set-password', title: mode === 'reset' ? 'Password changed' : 'Account activated', message: 'You can now log in.' })
      onDone(mode)
    } catch (error) {
      if (error?.response?.data?.code === 'invalid_token') {
        setExpired(true)
        return
      }
      applyFieldErrors(error, setError, ['password', 'confirm_password'])
      toast.error({ key: 'set-password', title: 'Couldn’t set your password', message: describeError(error) })
    }
  }

  if (expired) return <InvalidLink />

  return (
    <>
      <motion.div variants={fadeUp}>
        <span className="grid size-14 place-items-center rounded-2xl bg-ocean-tint text-ocean">
          <KeyRound className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl font-extrabold tracking-[-0.01em] text-navy">{mode === 'reset' ? 'Set a new password' : 'Create your password'}</h1>
        <p className="mt-2 text-slate">
          {firstName ? `Hi ${firstName}! ` : ''}
          {mode === 'reset' ? 'After this, you’ll be signed out on other devices.' : 'You’ll use it with your Student ID or email to log in.'}
        </p>
      </motion.div>
      <motion.form variants={fadeUp} noValidate onSubmit={handleSubmit(onSubmit)} className="mt-7 rounded-3xl border border-line bg-white p-5 shadow-soft sm:p-7">
        <PasswordField id="password" label="New password" required autoComplete="new-password" error={errors.password?.message} {...register('password')} />
        <PasswordStrength password={password} className="mt-3" />
        <PasswordField id="confirm_password" label="Confirm password" required autoComplete="new-password" className="mt-5" error={errors.confirm_password?.message} {...register('confirm_password')} />
        <LoadingButton type="submit" icon={ShieldCheck} loading={isSubmitting} loadingText="Saving…" className="mt-7 w-full">
          {mode === 'reset' ? 'Set new password' : 'Create password'}
        </LoadingButton>
      </motion.form>
    </>
  )
}

function Success({ mode }) {
  return (
    <motion.div variants={fadeUp} className="text-center">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-approved/12 text-green-700">
        <CheckCircle2 className="size-8" aria-hidden />
      </span>
      <h1 className="mt-5 text-3xl font-extrabold text-navy">{mode === 'reset' ? 'Password changed' : 'You’re all set!'}</h1>
      <p className="mt-2 text-slate">
        {mode === 'reset' ? 'Log in with your new password. Other devices were signed out.' : 'Your account is active. Log in with your Student ID or email and your new password.'}
      </p>
      <Link to="/login" className={`${btn.gold} mt-7 w-full`}>
        <LogIn className="size-4" aria-hidden /> Log in
      </Link>
    </motion.div>
  )
}

function InvalidLink() {
  return (
    <motion.div variants={fadeUp} className="text-center">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-pending/15 text-amber-800">
        <LinkIcon className="size-8" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold text-navy">This link has expired or was already used</h1>
      <p className="mt-2 text-slate">Links work once. Activation links last 48 hours and reset links 45 minutes. Request a new one below.</p>
      <div className="mt-7 flex flex-col gap-2">
        <Link to="/activate" className={btn.gold}>
          Request a new activation link
        </Link>
        <Link to="/forgot-password" className={btn.outline}>
          Request a password reset link
        </Link>
      </div>
    </motion.div>
  )
}
