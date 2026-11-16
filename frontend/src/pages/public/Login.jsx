import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion, useReducedMotion } from 'motion/react'
import { z } from 'zod'
import { AlertCircle, ArrowLeft, Check, Clock, Loader2, LogIn } from 'lucide-react'
import { describeLoginError } from '@/api/auth'
import { PasswordField, TextField } from '@/components/common/FormField'
import FullPageLoader from '@/components/common/FullPageLoader'
import ProgressRing from '@/components/common/ProgressRing'
import Seal from '@/components/common/Seal'
import { homeFor } from '@/config/roles'
import { site } from '@/config/site'
import { STUDENT_ID_EXAMPLE, normalizeIdentifier } from '@/config/studentId'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { fadeUp } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

// Only check that the fields aren't empty. No Student ID format check here:
// wrong values simply get the generic "Incorrect ID/email or password."
const schema = z.object({
  identifier: z.string().trim().min(1, 'Enter your Student ID or school email.'),
  password: z.string().min(1, 'Enter your password.'),
})

export default function Login() {
  const { status, user, login } = useAuth()
  const toast = useToast()
  const reduceMotion = useReducedMotion()
  const [formError, setFormError] = useState(null)

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onBlur', // validate when leaving a field, then live after the first error
    defaultValues: { identifier: '', password: '' },
  })

  // Autofocus the first field once the form is on screen
  useEffect(() => {
    if (status === 'unauthenticated') setFocus('identifier')
  }, [status, setFocus])

  const onSubmit = async ({ identifier, password }) => {
    setFormError(null)
    // Same key → this one toast is reused and updated in place (no duplicates)
    const toastId = toast.pending({ key: 'login', title: 'Signing in…' })
    try {
      const loggedIn = await login(normalizeIdentifier(identifier), password)
      toast.update(toastId, {
        type: 'success',
        title: `Welcome back, ${loggedIn.first_name || loggedIn.full_name}`,
        message: undefined,
      })
      // Redirect happens below when status becomes "authenticated"
    } catch (error) {
      const message = describeLoginError(error)
      setFormError(message)
      toast.update(toastId, { type: 'error', title: 'Couldn’t sign you in', message })
      setFocus('password')
    }
  }

  // While checking for an existing session, don't flash the form
  if (status === 'loading') return <FullPageLoader />
  if (status === 'authenticated' && user) return <Navigate to={homeFor(user.role)} replace />

  return (
    <div className="min-h-svh bg-surface lg:grid lg:grid-cols-[1.05fr_1fr]">
      <BrandPanel />

      <main className="flex min-h-svh flex-col px-5 py-5 sm:px-8 lg:px-14">
        {/* top bar: brand on mobile, back link everywhere */}
        <div className="flex items-center justify-between">
          <Link to="/" className="flex min-h-12 items-center gap-3 lg:invisible" aria-label={`${site.name} home`}>
            <Seal className="size-9" />
            <span className="leading-tight">
              <span className="block text-[17px] font-bold text-navy">{site.name}</span>
              <span className="block text-xs text-slate">{site.tagline}</span>
            </span>
          </Link>
          <Link to="/" className={cn(btn.ghost, 'h-11 px-4 text-sm')}>
            <ArrowLeft className="size-4" aria-hidden /> Back to home
          </Link>
        </div>

        <motion.div
          initial={reduceMotion ? false : 'hidden'}
          animate="show"
          variants={fadeUp}
          className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10"
        >
          <h1 className="text-3xl font-extrabold tracking-[-0.01em] text-navy sm:text-4xl">
            Log in to <span className="text-ocean">{site.name}</span>
          </h1>
          <p className="mt-2 text-slate">
            Students use their Student ID. Staff and registrar use their school email.
          </p>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-8 rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-7"
          >
            {/* Credential errors are announced politely to screen readers */}
            <div aria-live="polite">
              {formError && (
                <div className="mb-5 flex gap-2.5 rounded-xl border border-rejected/25 bg-danger-tint p-3.5 text-sm font-medium text-red-700">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {formError}
                </div>
              )}
            </div>

            <TextField
              id="identifier"
              label="Student ID or email"
              placeholder={`e.g. ${STUDENT_ID_EXAMPLE}`}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              error={errors.identifier?.message}
              {...register('identifier')}
            />

            <PasswordField
              id="password"
              label="Password"
              autoComplete="current-password"
              className="mt-5"
              error={errors.password?.message}
              labelAction={
                <Link to="/forgot-password" className="text-sm font-semibold text-ocean hover:underline">
                  Forgot password?
                </Link>
              }
              {...register('password')}
            />

            <button type="submit" disabled={isSubmitting} className={cn(btn.gold, 'mt-7 h-12 w-full disabled:cursor-wait disabled:opacity-80')}>
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Signing in…
                </>
              ) : (
                <>
                  <LogIn className="size-4" aria-hidden /> Log in
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-slate">
            First time here?{' '}
            <Link to="/activate" className="font-semibold text-ocean hover:underline">
              Activate your account
            </Link>
          </p>
        </motion.div>

        <p className="text-center text-xs text-slate">Official {site.tagline}</p>
      </main>
    </div>
  )
}

/** Left panel on desktop: brand + a sample progress card. Hidden on mobile. */
function BrandPanel() {
  return (
    // Campus photo slot: add the real photo later as a background here with a navy overlay.
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-navy via-navy to-ocean p-12 text-white lg:flex lg:flex-col">
      <span aria-hidden className="absolute -top-24 -right-24 size-96 rounded-full border border-white/10" />
      <span aria-hidden className="absolute -bottom-32 -left-16 size-[28rem] rounded-full border border-white/10" />

      <Link to="/" className="relative flex items-center gap-3">
        <Seal className="size-11 ring-offset-navy" />
        <span className="leading-tight">
          <span className="block text-xl font-bold">{site.name}</span>
          <span className="block text-sm text-white/70">{site.tagline}</span>
        </span>
      </Link>

      <div className="relative my-auto max-w-md">
        <h2 className="text-4xl leading-tight font-extrabold tracking-[-0.01em]">
          Your clearance, <span className="text-gold">tracked online.</span>
        </h2>
        <p className="mt-4 text-lg text-white/75">See every office’s approval in one place.</p>

        {/* SAMPLE CONTENT — illustration only */}
        <div aria-hidden className="mt-10 flex items-center gap-6 rounded-2xl bg-white p-6 text-ink shadow-lift">
          <ProgressRing value={5} total={7} caption="approved" size={110} stroke={10} />
          <ul className="flex-1 space-y-2.5 text-sm">
            {['Library', 'Finance'].map((office) => (
              <li key={office} className="flex items-center gap-2">
                <span className="grid size-5 place-items-center rounded-full bg-approved text-white">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                {office}
                <span className="ml-auto text-xs font-semibold text-green-700">Approved</span>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span className="grid size-5 place-items-center rounded-full bg-pending/15 text-amber-600">
                <Clock className="size-3" />
              </span>
              Registrar
              <span className="ml-auto text-xs font-semibold text-amber-700">Pending</span>
            </li>
          </ul>
        </div>
      </div>

      <p className="relative text-sm text-white/60">Official {site.tagline}</p>
    </aside>
  )
}
