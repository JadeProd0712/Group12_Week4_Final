import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { prewarmBackend } from '@/api/axios'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, Mail, MapPin, Phone } from 'lucide-react'
import { Logo } from '@/components/common/Brand'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useSite } from '@/hooks/useSite'
import { ease, stagger } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * Shared frame for the public account pages (Activate, Forgot password, Set password).
 * Same look as Login: phones = one column; tablet/desktop = campus photo panel + content.
 */
export default function AuthLayout({ title, panelTitle, panelText, back = { to: '/login', label: 'Back to log in' }, children }) {
  const site = useSite() // office details from the server (the registrar can edit them)
  const reduceMotion = useReducedMotion()
  usePageTitle(title)
  useEffect(() => prewarmBackend(), []) // wake the API early (Render free plan sleeps)

  return (
    <div className="min-h-svh bg-surface md:grid md:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-navy text-white md:flex md:flex-col md:p-10 lg:p-12">
        <img src="/images/login-bg.webp" alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
        <div aria-hidden className="absolute inset-0 bg-linear-to-br from-navy/95 via-navy/88 to-ocean/80" />
        <div className="relative">
          <Logo tone="light" />
        </div>
        <div className="relative my-auto max-w-md py-10">
          <h2 className="text-3xl leading-tight font-extrabold tracking-[-0.01em] lg:text-4xl">{panelTitle}</h2>
          {panelText && <p className="mt-4 text-lg text-white/85">{panelText}</p>}
        </div>
        <p className="relative text-sm text-white/75">{site.school}</p>
      </aside>

      <main className="flex min-h-svh flex-col px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+20px)] sm:px-8 lg:px-14">
        <div className="flex min-h-12 items-center justify-between gap-2">
          <Logo className="md:invisible" subtitle={false} />
          {back && (
            <Link to={back.to} className={cn(btn.ghost, 'h-11 px-3 text-sm')}>
              <ArrowLeft className="size-4" aria-hidden /> {back.label}
            </Link>
          )}
        </div>
        <motion.div
          initial={reduceMotion ? false : 'hidden'}
          animate="show"
          variants={stagger(0.06)}
          transition={{ ease }}
          className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8"
        >
          {children}
        </motion.div>
        <p className="text-center text-xs text-slate">
          {site.school} · {site.office}
        </p>
      </main>
    </div>
  )
}

/** "Can't activate? Ask the registrar" — the human fallback, with the office contacts. */
export function AskRegistrar({ className }) {
  const site = useSite() // office details from the server (the registrar can edit them)
  // TODO: confirm these contact details with the Registrar's Office.
  return (
    <div className={cn('rounded-2xl border border-line bg-white p-4 text-sm', className)}>
      <p className="font-bold text-navy">Can’t activate or no email arrived? Ask the registrar.</p>
      <p className="mt-1 text-slate">Bring your school ID to the {site.office}. They can check your email on file and send a new link.</p>
      <ul className="mt-3 space-y-1.5 text-slate">
        <li className="flex items-center gap-2">
          <Phone className="size-4 shrink-0 text-ocean" aria-hidden />
          <a href={`tel:${site.phone.replace(/[^\d+]/g, '')}`} className="hover:text-ocean hover:underline">{site.phone}</a>
        </li>
        <li className="flex items-center gap-2">
          <Mail className="size-4 shrink-0 text-ocean" aria-hidden />
          <a href={`mailto:${site.email}`} className="break-all hover:text-ocean hover:underline">{site.email}</a>
        </li>
        <li className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-ocean" aria-hidden />
          {site.address} · {site.hours}
        </li>
      </ul>
    </div>
  )
}
