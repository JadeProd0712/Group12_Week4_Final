import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Clock, FileCheck, GraduationCap, LifeBuoy, LogIn, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react'
import { Dialog, Sheet } from '@/components/common/Overlay'
import { site as brand } from '@/config/site'
import { useSite } from '@/hooks/useSite'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { fadeUp, stagger } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Welcome screen (the first page after the launch screen).
 *
 * The picture (campus, cap, books, diploma, white wave, corner circles) is ONE image file:
 *   frontend/public/images/cleartrack-welcome-bg.png   (941 × 1672, portrait)
 * Replace that file to change the art. No code change needed. All TEXT is built here,
 * never baked into the image, so it stays sharp, translatable and accessible.
 *
 * Phones: full screen. Tablet/desktop: a phone-width column (max 480px) centered on a
 * soft light-blue page, so the portrait art is never stretched.
 */

export const WELCOME_BG = '/images/cleartrack-welcome-bg.png'

export default function WelcomeScreen() {
  const [helpOpen, setHelpOpen] = useState(false)
  return (
    <div className="min-h-dvh overflow-x-hidden bg-ocean-tint">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-white md:shadow-lift">
        <WelcomeBackground />

        <WelcomeBranding />

        {/* Spacer: keeps the white content BELOW the wave + illustration.
            The art's wave sits ~40% down; whichever is bigger wins:
            43% of the screen height, or 76% of the column width (wide, short screens). */}
        <div aria-hidden className="shrink-0" style={{ height: 'max(43dvh, calc(min(100vw, 480px) * 0.76))' }} />

        <motion.main
          variants={stagger(0.07, 0.1)}
          initial="hidden"
          animate="show"
          className="relative flex flex-1 flex-col items-center px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center"
        >
          <WelcomeHeading />
          <WelcomeLoginButton />
          <motion.div variants={fadeUp} className="mt-8 flex w-full items-center gap-3" role="separator" aria-label="Graduating and Transferring Students">
            <span className="h-px flex-1 bg-line" />
            <span className="text-xs font-semibold tracking-wide text-slate">Graduating and Transferring Students</span>
            <span className="h-px flex-1 bg-line" />
          </motion.div>
          <WelcomeFeatures />
          <motion.button
            variants={fadeUp}
            type="button"
            onClick={() => setHelpOpen(true)}
            className="mt-6 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-ocean hover:bg-ocean-tint focus-visible:ring-2 focus-visible:ring-ocean focus-visible:outline-none"
          >
            <LifeBuoy className="size-4" aria-hidden /> Need help?
          </motion.button>
        </motion.main>
      </div>

      <HelpOverlay open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}

/** The single background image, filling the column from the top. Decorative. */
export function WelcomeBackground() {
  return (
    <img
      src={WELCOME_BG}
      alt=""
      aria-hidden
      fetchPriority="high"
      draggable={false}
      className="pointer-events-none absolute inset-0 size-full object-cover object-top select-none"
    />
  )
}

/** Logo + name, top left, over the blue part of the image (below the phone's notch). */
export function WelcomeBranding() {
  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+16px)]"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-navy/40 ring-2 ring-gold backdrop-blur-sm" aria-hidden>
        <GraduationCap className="size-6 text-white" />
      </span>
      <span className="leading-tight [text-shadow:0_1px_6px_rgb(11_58_79/0.6)]">
        <span className="block text-lg font-extrabold text-white">{brand.name}</span>
        <span className="block text-xs font-medium text-white">{brand.tagline}</span>
      </span>
    </motion.header>
  )
}

export function WelcomeHeading() {
  return (
    <motion.div variants={fadeUp}>
      <p className="text-lg font-semibold text-slate">Welcome to</p>
      <h1 className="relative mt-1 inline-block text-[2.6rem] leading-none font-extrabold tracking-[-0.02em] text-navy">
        {brand.name}
        {/* gold underline accent */}
        <span aria-hidden className="absolute -bottom-2.5 left-1/2 h-1.5 w-16 -translate-x-1/2 rounded-full bg-gold" />
      </h1>
      <p className="mx-auto mt-6 max-w-xs text-base text-ink">A Smarter Way to Complete Your Student Documents</p>
    </motion.div>
  )
}

/** The one primary action: go to the existing /login page. */
export function WelcomeLoginButton() {
  return (
    <motion.div variants={fadeUp} className="mt-8 w-full">
      <Link to="/login" className={cn(btn.gold, 'h-14 w-full text-base shadow-lift hover:-translate-y-0.5')}>
        <LogIn className="size-5" aria-hidden />
        Login
      </Link>
    </motion.div>
  )
}

const FEATURES = [
  { icon: ShieldCheck, label: 'Secure' },
  { icon: Clock, label: 'Convenient' },
  { icon: FileCheck, label: 'Paperless' },
]

export function WelcomeFeatures() {
  return (
    <motion.ul variants={fadeUp} className="mt-6 grid w-full grid-cols-3 divide-x divide-line">
      {FEATURES.map(({ icon: Icon, label }) => (
        <li key={label} className="flex flex-col items-center gap-1.5 px-2 py-1">
          <Icon className="size-6 text-ocean" aria-hidden />
          <span className="text-sm font-semibold text-navy">{label}</span>
        </li>
      ))}
    </motion.ul>
  )
}

/** "Need help?": Registrar's Office contacts. Bottom sheet on phones, centered dialog on larger screens. */
function HelpOverlay({ open, onClose }) {
  const site = useSite() // office details from the server (the registrar can edit them)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  // TODO: confirm these contact details with the Registrar's Office (taken from the Request Slip).
  const rows = [
    { icon: Phone, label: 'Telephone', value: site.phone, href: `tel:${site.phone.replace(/[^\d+]/g, '')}` },
    { icon: Mail, label: 'Email', value: site.email, href: `mailto:${site.email}` },
    { icon: MapPin, label: 'Address', value: site.address },
    { icon: Clock, label: 'Office hours', value: site.hours },
  ]
  const body = (
    <>
      <ul className="space-y-1">
        {rows.map(({ icon: Icon, label, value, href }) => (
          <li key={label}>
            {(() => {
              const inner = (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block text-xs font-bold tracking-wide text-slate uppercase">{label}</span>
                    <span className="block font-semibold break-words text-navy">{value}</span>
                  </span>
                </>
              )
              return href ? (
                <a href={href} className="flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 hover:bg-surface">
                  {inner}
                </a>
              ) : (
                <div className="flex min-h-14 items-center gap-3 px-2 py-2">{inner}</div>
              )
            })()}
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
        First time logging in? Activate your account from the login page. Can’t activate? Ask the {site.office}.
      </p>
    </>
  )
  const props = { open, onClose, icon: LifeBuoy, title: 'Need help?', description: `${site.office} · ${site.school}` }
  return isDesktop ? <Dialog {...props}>{body}</Dialog> : <Sheet {...props}>{body}</Sheet>
}
