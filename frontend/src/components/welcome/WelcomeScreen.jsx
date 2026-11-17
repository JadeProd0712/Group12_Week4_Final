import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { CheckCircle2, Clock, FileCheck, FilePlus2, GraduationCap, LifeBuoy, LogIn, Mail, MapPin, PackageCheck, Phone, Search, ShieldCheck } from 'lucide-react'
import { Dialog, Sheet } from '@/components/common/Overlay'
import { site as brand } from '@/config/site'
import VersionStamp from '@/components/common/VersionStamp'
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

// Small WebP copy of cleartrack-welcome-bg.png (55 KB instead of 1.3 MB). Regenerate it if you change the PNG.
export const WELCOME_BG = '/images/cleartrack-welcome-bg.webp'
export const WELCOME_DESKTOP_BG = '/images/cleartrack-welcome-desktop.webp' // top part only, no wave

/*
 * FULL-BLEED on every device: no outer padding, no card, no rounded frame, no page background
 * showing around the screen (that "card" look was what caused the white gaps).
 *
 *   phones (< 768px)                       one column: the art on top, the white wave area to the bottom
 *   tablet PORTRAIT (768–1023, taller)     stacked: the art across the top 45%, content centered below
 *   tablet LANDSCAPE and desktop (768+ wide, or 1024+)   split screen: art left, content right, 100dvh
 */
export default function WelcomeScreen() {
  const [helpOpen, setHelpOpen] = useState(false)
  const onHelp = () => setHelpOpen(true)
  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-white">
      <PhoneWelcome onHelp={onHelp} />
      <TabletPortraitWelcome onHelp={onHelp} />
      <SplitWelcome onHelp={onHelp} />
      <HelpOverlay open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}

/** Phones: the portrait art (with its white wave) fills the top; content starts below the wave. */
function PhoneWelcome({ onHelp }) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-white md:hidden">
      {/* The art block is sized by the IMAGE's own shape, never by the screen height (browser bars and
          the keyboard change the height, which made "Welcome to" slide up onto the diploma).
          941 × 735 = the top 44% of the 941 × 1672 picture: the campus, cap, books, diploma and the
          wave. The rest of the picture is plain white, so the page's white background continues it.
          The content then sits BELOW this block in normal flow, so it can never overlap. */}
      <div className="relative w-full shrink-0 overflow-hidden" style={{ aspectRatio: '941 / 735' }}>
        <img
          src={WELCOME_BG}
          alt=""
          aria-hidden
          fetchPriority="high"
          draggable={false}
          className="pointer-events-none absolute inset-x-0 top-0 h-auto w-full select-none"
        />
        <WelcomeBranding />
      </div>
      <motion.main
        variants={stagger(0.07, 0.1)}
        initial="hidden"
        animate="show"
        className="relative mx-auto flex w-full max-w-[460px] flex-1 flex-col items-center px-6 pt-2 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center"
      >
        <WelcomeContent onHelp={onHelp} />
        <VersionStamp className="mt-4" />
      </motion.main>
    </div>
  )
}

/** Tablet portrait: art across the top (no wave, it's the desktop crop), content centered below. */
function TabletPortraitWelcome({ onHelp }) {
  return (
    <div className="hidden min-h-dvh w-full flex-col bg-white md:max-lg:portrait:flex">
      <div className="relative isolate h-[45dvh] w-full shrink-0 overflow-hidden">
        <ArtPanelImage />
        <PanelBranding />
      </div>
      <motion.main
        variants={stagger(0.07, 0.1)}
        initial="hidden"
        animate="show"
        className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-8 py-10 text-center"
      >
        <WelcomeContent onHelp={onHelp} steps />
        <SchoolLine />
      </motion.main>
    </div>
  )
}

/** Tablet landscape, laptop and desktop: full-viewport split screen, edge to edge. */
function SplitWelcome({ onHelp }) {
  return (
    <div className="hidden min-h-dvh w-full grid-cols-[52fr_48fr] bg-white md:landscape:grid lg:grid">
      <aside className="relative isolate min-h-dvh overflow-hidden">
        <ArtPanelImage />
        <PanelBranding />
      </aside>
      <motion.main
        variants={stagger(0.07, 0.1)}
        initial="hidden"
        animate="show"
        className="flex min-h-dvh flex-col items-center justify-center px-8 py-10 text-center lg:px-12"
      >
        {/* the content column is capped (also on ultra-wide screens); the screen itself never is */}
        <div className="flex w-full max-w-[460px] flex-1 flex-col items-center justify-center">
          <WelcomeContent onHelp={onHelp} steps />
        </div>
        <SchoolLine />
      </motion.main>
    </div>
  )
}

/** The illustration for tablet/desktop panels: the top part of the art (no wave), anchored to the
 *  bottom so the cap, books and diploma stay in view while the sky gets cropped first. */
function ArtPanelImage() {
  return (
    <>
      <img src={WELCOME_DESKTOP_BG} alt="" aria-hidden fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover object-[center_bottom]" />
      {/* navy only near the logo (top-left) so the white text keeps 4.5:1 contrast */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-b from-navy/85 via-navy/20 to-transparent" />
    </>
  )
}

function PanelBranding() {
  return (
    <div className="flex items-center gap-3 p-8 lg:p-10">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-navy/40 ring-2 ring-gold backdrop-blur-sm" aria-hidden>
        <GraduationCap className="size-6 text-white" />
      </span>
      <span className="leading-tight text-white">
        <span className="block text-xl font-extrabold">{brand.name}</span>
        <span className="block text-sm font-medium text-white/90">{brand.tagline}</span>
      </span>
    </div>
  )
}

function SchoolLine() {
  return (
    <>
      <p className="mt-6 text-xs text-slate">Dalubhasaan ng Lungsod ng Lucena · Registrar’s Office</p>
      <VersionStamp className="mt-1" />
    </>
  )
}

const STEPS = [
  { icon: FilePlus2, label: 'Request', text: 'Pick your documents online' },
  { icon: Search, label: 'Review', text: 'Bring the signed form' },
  { icon: CheckCircle2, label: 'Approved', text: 'The Registrar verifies it' },
  { icon: PackageCheck, label: 'Claim', text: 'Get your document' },
]

/** The same content on every layout (steps strip only where there's room). */
function WelcomeContent({ onHelp, steps = false }) {
  return (
    <>
      <WelcomeHeading />
      <WelcomeLoginButton />
      <motion.div variants={fadeUp} className="mt-8 flex w-full items-center gap-3" role="separator" aria-label="Graduating and Transferring Students">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs font-semibold tracking-wide text-slate">Graduating and Transferring Students</span>
        <span className="h-px flex-1 bg-line" />
      </motion.div>
      <WelcomeFeatures />
      {steps && (
        <motion.ol variants={fadeUp} aria-label="How it works" className="mt-8 grid w-full grid-cols-4 gap-2 rounded-2xl bg-surface p-3 text-left">
          {STEPS.map((st, i) => (
            <li key={st.label} className="flex flex-col items-center gap-1 text-center">
              <span className="relative grid size-10 place-items-center rounded-full bg-white text-ocean shadow-soft">
                <st.icon className="size-5" aria-hidden />
                <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-navy text-[10px] font-bold text-white">{i + 1}</span>
              </span>
              <span className="text-sm font-bold text-navy">{st.label}</span>
              <span className="text-xs leading-snug text-slate">{st.text}</span>
            </li>
          ))}
        </motion.ol>
      )}
      <motion.button
        variants={fadeUp}
        type="button"
        onClick={onHelp}
        className="mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-ocean hover:bg-ocean-tint focus-visible:ring-2 focus-visible:ring-ocean focus-visible:outline-none"
      >
        <LifeBuoy className="size-4" aria-hidden /> Need help?
      </motion.button>
    </>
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
      <h1 className="mt-1 text-[2.6rem] leading-none font-extrabold tracking-[-0.02em] text-navy sm:text-5xl">{brand.name}</h1>
      {/* gold underline accent: a normal block centered with mx-auto (no absolute positioning, so it
          can never drift sideways or stretch past the edge) */}
      <span aria-hidden className="mx-auto mt-3 block h-1.5 w-16 rounded-full bg-gold" />
      <p className="mx-auto mt-5 max-w-xs text-base text-ink sm:max-w-sm sm:text-lg">A Smarter Way to Complete Your Student Documents</p>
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
