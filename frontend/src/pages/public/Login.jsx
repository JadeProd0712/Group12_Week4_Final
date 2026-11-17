import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion, useReducedMotion } from 'motion/react'
import { z } from 'zod'
import { AlertCircle, ArrowLeft, BadgeCheck, Check, Clock, FileCheck, IdCard, LockKeyhole, LogIn, RadioTower } from 'lucide-react'
import { describeLoginError } from '@/api/auth'
import { Logo, LogoMark } from '@/components/common/Brand'
import VersionStamp from '@/components/common/VersionStamp'
import { PasswordField, TextField } from '@/components/common/FormField'
import FullPageLoader from '@/components/common/FullPageLoader'
import LoadingButton from '@/components/common/LoadingButton'
import { landingFor } from '@/config/roles'
import { site } from '@/config/site'
import { STATUS, TRACK } from '@/config/status'
import { STUDENT_ID_EXAMPLE, normalizeIdentifier } from '@/config/studentId'
import { prewarmBackend } from '@/api/axios'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToast } from '@/hooks/useToast'
import { ease, fadeUp, stagger } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

// Only check that the fields aren't empty. No Student ID format check here:
// wrong values simply get the generic "Incorrect ID/email or password."
const schema = z.object({
  identifier: z.string().trim().min(1, 'Enter your Student ID or email.'),
  password: z.string().min(1, 'Enter your password.'),
})

/**
 * One login for everyone (Student ID or email + password). The role decides where you land.
 *   phones          : brand row → "Welcome back" → form card → activate link → trust row
 *   tablet/desktop  : split screen. Left = campus photo under a navy→ocean overlay with the
 *                     real status steps; right = the same form.
 */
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
    // Validate only when the user presses Log in (no red error on an untouched field),
    // then live while they fix it.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { identifier: '', password: '' },
  })

  usePageTitle() // tab shows just "ClearTrack"
  useEffect(() => prewarmBackend(), []) // wake the API while the visitor reads/types

  // Autofocus the first field on larger screens only (on phones it would pop up the keyboard)
  useEffect(() => {
    if (status === 'unauthenticated' && window.matchMedia('(min-width: 768px)').matches) setFocus('identifier')
  }, [status, setFocus])

  const onSubmit = async ({ identifier, password }) => {
    setFormError(null)
    // Same key → this one toast is reused and updated in place (no duplicates)
    const toastId = toast.pending({ key: 'login', title: 'Signing in…' })
    try {
      const loggedIn = await login(normalizeIdentifier(identifier), password)
      toast.update(toastId, { type: 'success', title: `Welcome back, ${loggedIn.first_name || loggedIn.full_name}`, message: undefined })
      // The redirect happens below when status becomes "authenticated"
    } catch (error) {
      const message = describeLoginError(error)
      setFormError(message)
      toast.update(toastId, { type: 'error', title: 'Couldn’t sign you in', message })
      setFocus('password')
    }
  }

  // While checking for an existing session, don't flash the form
  if (status === 'loading') return <FullPageLoader />
  if (status === 'authenticated' && user) return <Navigate to={landingFor(user)} replace />

  return (
    <div className="min-h-svh overflow-x-clip bg-surface md:grid md:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* tablet / desktop: photo panel on the left */}
      <PhotoPanel />

      <main className="flex min-h-svh flex-col pb-[calc(env(safe-area-inset-bottom)+20px)] md:px-8 md:pt-6 lg:px-14">
        {/* phones: campus photo hero with the welcome text, ending in a white curve */}
        <MobileHero />

        {/* tablet / desktop: Back to home sits above the card */}
        <div className="hidden min-h-12 items-center justify-end md:flex">
          <Link to="/" className={cn(btn.ghost, 'h-11 px-3 text-sm')}>
            <ArrowLeft className="size-4" aria-hidden /> Back to home
          </Link>
        </div>

        <motion.div
          initial={reduceMotion ? false : 'hidden'}
          animate="show"
          variants={stagger(0.06)}
          className="relative z-10 mx-auto -mt-8 flex w-full max-w-md flex-1 flex-col px-4 md:mt-0 md:justify-center md:px-0 md:py-8"
        >
          {/* the heading lives in the photo hero on phones */}
          <motion.div variants={fadeUp} className="mb-7 hidden md:block">
            <h1 className="text-4xl font-extrabold tracking-[-0.01em] text-navy">Welcome back</h1>
            <p className="mt-2 text-slate">Log in to check your document status.</p>
          </motion.div>

          {/* the card overlaps the hero curve on phones (-mt-8) */}
          <motion.form variants={fadeUp} onSubmit={handleSubmit(onSubmit)} noValidate className="rounded-3xl border border-line bg-white p-5 shadow-lift sm:p-7">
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
              icon={IdCard}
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
              icon={LockKeyhole}
              autoComplete="current-password"
              className="mt-5"
              error={errors.password?.message}
              labelAction={
                <Link to="/forgot-password" className="rounded text-sm font-semibold text-ocean hover:underline focus-visible:ring-2 focus-visible:ring-ocean focus-visible:outline-none">
                  Forgot password?
                </Link>
              }
              {...register('password')}
            />

            <LoadingButton type="submit" icon={LogIn} loading={isSubmitting} loadingText="Signing in…" className="mt-7 w-full">
              Log in
            </LoadingButton>
          </motion.form>

          <motion.p variants={fadeUp} className="mt-6 text-center text-slate">
            First time here?{' '}
            <Link to="/activate" className="font-semibold text-ocean hover:underline">
              Activate your account
            </Link>
          </motion.p>

          <motion.ul variants={fadeUp} className="mt-7 flex items-center justify-center gap-x-4 gap-y-2 text-sm font-medium text-slate" aria-label="About ClearTrack">
            <Trust icon={LockKeyhole} label="Secure" />
            <span aria-hidden className="h-4 w-px bg-line" />
            <Trust icon={RadioTower} label="Real-time" />
            <span aria-hidden className="h-4 w-px bg-line" />
            <Trust icon={BadgeCheck} label="Official" />
          </motion.ul>

          <p className="mt-auto pt-8 text-center text-xs text-slate">
            {site.school} · {site.office}
          </p>
          <VersionStamp className="mt-1 text-center" />
        </motion.div>
      </main>
    </div>
  )
}

/**
 * Phones only: the top ~40% is the campus photo under a navy→ocean overlay, with the logo,
 * Back to home and the welcome text in white, ending in a smooth curve into the page.
 * The curve is an SVG drawn in code (not part of the image), filled with the page color.
 */
function MobileHero() {
  const reduceMotion = useReducedMotion()
  return (
    <header className="relative isolate h-[40svh] max-h-[400px] min-h-[280px] overflow-hidden text-white md:hidden">
      <motion.img
        src="/images/login-bg.webp"
        alt=""
        aria-hidden
        fetchPriority="high"
        className="absolute inset-0 -z-20 size-full object-cover object-[center_bottom]"
        initial={reduceMotion ? false : { opacity: 0, scale: 1.04 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease }}
      />
      {/* overlay, strongest at the top and left where the text is, so white text keeps 4.5:1 contrast */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-b from-navy/65 via-navy/30 to-ocean/20" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-navy/35 via-navy/10 to-transparent" />

      {/* compact brand row: never wraps on 360–412px phones */}
      <div className="flex items-center justify-between gap-2 px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        <span className="flex min-w-0 items-center gap-2.5">
          <LogoMark tone="light" className="size-9" />
          <span className="min-w-0 leading-tight whitespace-nowrap">
            <span className="block text-base font-extrabold text-white">{site.name}</span>
            <span className="block truncate text-[11px] font-medium text-white/85">{site.tagline}</span>
          </span>
        </span>
        <Link to="/" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none">
          <ArrowLeft className="size-4" aria-hidden />
          <span className="max-[380px]:hidden">Back to home</span>
          <span className="min-[381px]:hidden">Home</span>
        </Link>
      </div>

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.1, ease }}
        className="absolute inset-x-0 bottom-14 flex items-end justify-between gap-3 px-5"
      >
        <div className="min-w-0">
          <h1 className="text-[2rem] leading-tight font-extrabold tracking-[-0.01em]">Welcome back</h1>
          <p className="mt-1 text-base text-white/90">Log in to check your document status.</p>
        </div>
        <ProgressBadge />
      </motion.div>

      {/* smooth curve into the page background */}
      <svg aria-hidden viewBox="0 0 390 48" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-12 w-full">
        <path d="M0 48 V24 C 90 52, 210 -4, 390 22 V48 Z" fill="var(--color-surface)" />
      </svg>
    </header>
  )
}

/**
 * Decorative badge on the hero: a ring around a file-check icon that fills to ~70% once.
 * No numbers, no office wording (the old "5 of 7" idea doesn't match this system).
 * Reduced motion: shown full and still.
 */
function ProgressBadge() {
  const reduceMotion = useReducedMotion()
  const r = 30
  const length = 2 * Math.PI * r
  return (
    <span aria-hidden className="relative grid size-[76px] shrink-0 place-items-center rounded-full bg-navy/45 backdrop-blur-sm">
      <svg viewBox="0 0 76 76" className="absolute inset-0 size-full -rotate-90">
        <circle cx="38" cy="38" r={r} fill="none" stroke="rgb(255 255 255 / 0.22)" strokeWidth="5" />
        <motion.circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="var(--color-gold)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={length}
          initial={{ strokeDashoffset: reduceMotion ? 0 : length }}
          animate={{ strokeDashoffset: reduceMotion ? 0 : length * 0.3 }}
          transition={{ duration: 1.1, delay: 0.3, ease }}
        />
      </svg>
      <FileCheck className="size-7 text-white" />
    </span>
  )
}

function Trust({ icon: Icon, label }) {
  return (
    <li className="flex items-center gap-1.5">
      <Icon className="size-4 text-ocean" aria-hidden />
      {label}
    </li>
  )
}

/**
 * Left panel (tablet + desktop): campus photo under a navy→ocean overlay.
 * Photo file: frontend/public/images/login-bg.webp (replace the placeholder with the real campus photo).
 * The steps are an illustration of the REAL request statuses (no offices).
 */
function PhotoPanel() {
  const reduceMotion = useReducedMotion()
  return (
    <aside className="relative hidden overflow-hidden bg-navy text-white md:flex md:flex-col md:p-10 lg:p-12">
      <motion.img
        src="/images/login-bg.webp"
        alt=""
        aria-hidden
        className="absolute inset-0 size-full object-cover object-center"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease }}
        fetchPriority="high"
      />
      {/* overlay keeps white text readable (contrast ≥ 4.5:1) over any photo */}
      <div aria-hidden className="absolute inset-0 bg-linear-to-br from-navy/75 via-navy/45 to-ocean/25" />

      <div className="relative">
        <Logo tone="light" />
      </div>

      <div className="relative my-auto max-w-md py-10">
        <h2 className="text-3xl leading-tight font-extrabold tracking-[-0.01em] lg:text-4xl">
          Check your document status <span className="text-gold">in real time.</span>
        </h2>
        <p className="mt-4 text-lg text-white/85">
          Submit your request online, bring the signed form to the {site.office}, and follow every step from your phone.
        </p>

        <StepsPreview />
      </div>

      <p className="relative text-sm text-white/75">{site.school}</p>
    </aside>
  )
}

/** Sample request moving through the real steps. Decorative only (aria-hidden). */
function StepsPreview() {
  const current = 2 // "Approved" is the current step in this sample
  return (
    <motion.ol
      aria-hidden
      variants={stagger(0.08, 0.2)}
      initial="hidden"
      animate="show"
      className="mt-10 hidden rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur-md md:block"
    >
      {TRACK.map((code, i) => {
        const meta = STATUS[code]
        const done = i < current
        const now = i === current
        return (
          <motion.li key={code} variants={fadeUp} className="relative flex items-center gap-3 py-2">
            {i < TRACK.length - 1 && (
              <span className={cn('absolute top-[38px] left-[15px] h-[calc(100%-28px)] w-0.5 rounded-full', done ? 'bg-gold' : 'bg-white/25')} />
            )}
            <span
              className={cn(
                'relative grid size-8 shrink-0 place-items-center rounded-full',
                done ? 'bg-gold text-navy' : now ? 'bg-white text-navy ring-4 ring-gold/40' : 'bg-white/15 text-white/80',
              )}
            >
              {done ? <Check className="size-4" strokeWidth={3} /> : now ? <meta.icon className="size-4" /> : <Clock className="size-4" />}
            </span>
            <span className={cn('flex-1 font-semibold', now ? 'text-white' : done ? 'text-white/90' : 'text-white/75')}>{meta.label}</span>
            {now && <span className="rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-navy">Now</span>}
          </motion.li>
        )
      })}
    </motion.ol>
  )
}
