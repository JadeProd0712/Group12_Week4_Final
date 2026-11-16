import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowDown, Bell, Check, CheckCircle2, Circle, Clock, LogIn, ShieldCheck } from 'lucide-react'
import CountUp from '@/components/common/CountUp'
import ProgressRing from '@/components/common/ProgressRing'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { ease, fadeUp, stagger } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

// SAMPLE CONTENT for the landing page demo only — not real student data.
// `mobile: false` rows are hidden on small screens to keep the card short.
const DEPARTMENTS = [
  { name: 'Library', status: 'APPROVED', mobile: true },
  { name: 'Finance', status: 'APPROVED', mobile: true },
  { name: 'Laboratory', status: 'APPROVED', mobile: true },
  { name: 'Guidance', status: 'APPROVED', mobile: false },
  { name: 'Cashier', status: 'APPROVED', mobile: false },
  { name: 'Registrar', status: 'PENDING', mobile: true },
  { name: "Dean's Office", status: 'WAITING', mobile: false },
]

const STATS = [
  { value: 7, label: 'Offices' },
  { value: 1, label: 'Dashboard' },
  { value: 0, label: 'Paper' },
]

/**
 * Load sequence (80ms apart): badge → headline (swoosh draws) → paragraph →
 * buttons → stats → card (office rows tick in, ring fills, stats count up).
 */
export default function Hero() {
  const reduceMotion = useReducedMotion()

  return (
    <section id="top" className="relative isolate overflow-hidden pt-28 pb-16 sm:pt-32 lg:pb-24">
      {/* background: white → off-white with a faint dot pattern */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-white to-surface" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-dots [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
      />

      <motion.div
        variants={stagger(0.08, 0.05)}
        initial={reduceMotion ? false : 'hidden'}
        animate="show"
        className="mx-auto grid max-w-6xl gap-8 px-5 lg:grid-cols-[1fr_1.1fr] lg:gap-x-14 lg:gap-y-8"
      >
        {/* 1. Text */}
        <motion.div variants={stagger(0.08)} className="lg:self-end">
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 rounded-full border border-ocean/15 bg-ocean/8 px-3.5 py-1.5 text-sm font-semibold text-ocean"
          >
            <ShieldCheck className="size-4" aria-hidden />
            Official Student Portal
          </motion.span>

          <motion.h1
            variants={fadeUp}
            className="mt-5 text-[2.5rem] leading-[1.1] font-extrabold tracking-[-0.01em] text-navy sm:text-5xl lg:text-6xl"
          >
            Your clearance,{' '}
            <span className="relative inline-block text-ocean">
              tracked online.
              <svg
                aria-hidden
                viewBox="0 0 300 12"
                preserveAspectRatio="none"
                className="absolute -bottom-2 left-0 h-3 w-full text-gold"
              >
                {/* the gold swoosh draws from left to right */}
                <motion.path
                  d="M2 9 C 80 2, 200 2, 298 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  variants={{
                    hidden: { pathLength: reduceMotion ? 1 : 0 },
                    show: { pathLength: 1, transition: { duration: 0.6, ease, delay: 0.35 } },
                  }}
                />
              </svg>
            </span>
          </motion.h1>

          <motion.p variants={fadeUp} className="mt-6 max-w-lg text-lg text-slate">
            See every office&apos;s approval in one place. No more going from office to office.
          </motion.p>
        </motion.div>

        {/* 2. Actions + stats (right after the paragraph, so they're above the fold on phones) */}
        <motion.div id="hero-actions" variants={stagger(0.08)} className="lg:self-start">
          <motion.div variants={fadeUp} className="flex flex-col gap-3 sm:flex-row">
            <Link to="/login" className={cn(btn.gold, 'h-14 w-full sm:w-auto sm:px-8')}>
              <LogIn className="size-4" aria-hidden /> Log in
            </Link>
            <a href="#how-it-works" className={cn(btn.outline, 'h-14 w-full sm:w-auto sm:px-7')}>
              See how it works <ArrowDown className="size-4" aria-hidden />
            </a>
          </motion.div>

          <motion.dl variants={fadeUp} className="mt-7 grid max-w-sm grid-cols-3 divide-x divide-line">
            {STATS.map((stat) => (
              <div key={stat.label} className="px-3 text-center first:pl-0 sm:px-5 sm:text-left sm:first:pl-0">
                <dt className="sr-only">{stat.label}</dt>
                <dd className="text-2xl font-extrabold text-navy">
                  <CountUp to={stat.value} />
                </dd>
                <dd className="text-xs font-semibold tracking-[0.14em] text-slate uppercase">{stat.label}</dd>
              </div>
            ))}
          </motion.dl>
        </motion.div>

        {/* 3. Visual — right column on desktop, after the buttons on mobile */}
        <motion.div variants={fadeUp} className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          <HeroVisual />
        </motion.div>
      </motion.div>
    </section>
  )
}

function HeroVisual() {
  const isTabletUp = useMediaQuery('(min-width: 640px)')

  return (
    // pb leaves room under the card for the notification, so nothing collides
    <div className="relative mx-auto w-full max-w-xl animate-float pb-10 sm:pb-12">
      <div className="relative rounded-2xl border border-line bg-white p-5 shadow-lift sm:p-6 sm:pb-8">
        {/* "Approved" chip — fully inside the visible area */}
        <span className="absolute -top-3.5 right-4 inline-flex items-center gap-1.5 rounded-full border border-approved/30 bg-white px-3 py-1.5 text-xs font-bold text-green-700 shadow-soft">
          <CheckCircle2 className="size-4" aria-hidden /> Approved
        </span>

        <p className="text-sm font-semibold text-navy">
          My Clearance <span className="font-normal text-slate">· Graduating</span>
        </p>

        <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:gap-6">
          <ProgressRing value={5} total={7} caption="offices approved" size={isTabletUp ? 150 : 120} />

          {/* office rows tick in one by one (120ms apart) */}
          <motion.ul
            variants={stagger(0.12, 0.35)}
            className="relative w-full flex-1 space-y-1 before:absolute before:top-4 before:bottom-4 before:left-[13px] before:w-px before:bg-line"
          >
            {DEPARTMENTS.map((dept) => (
              <DepartmentRow key={dept.name} {...dept} />
            ))}
          </motion.ul>
        </div>
      </div>

      {/* Notification card (tablet/desktop), sits under the card's lower-left corner */}
      <div className="absolute bottom-0 -left-2 hidden items-center gap-3 rounded-2xl border border-line bg-white py-3 pr-5 pl-3 shadow-lift sm:flex lg:-left-8">
        <span className="grid size-10 place-items-center rounded-xl bg-ocean/10 text-ocean">
          <Bell className="size-5" aria-hidden />
        </span>
        <span className="leading-tight">
          <span className="block text-sm font-semibold text-ink">Finance approved your clearance</span>
          <span className="block text-xs text-slate">2 min ago</span>
        </span>
      </div>
    </div>
  )
}

const rowVariants = {
  hidden: { opacity: 0, x: -8 },
  show: { opacity: 1, x: 0, transition: { duration: 0.25, ease } },
}

function DepartmentRow({ name, status, mobile }) {
  const icon = {
    APPROVED: (
      <span className="grid size-7 place-items-center rounded-full bg-approved text-white">
        <Check className="size-4" strokeWidth={3} aria-hidden />
      </span>
    ),
    PENDING: (
      <span className="relative grid size-7 place-items-center rounded-full bg-pending/15 text-amber-600">
        <span className="absolute inset-0 animate-ping rounded-full bg-pending/25 motion-reduce:hidden" />
        <Clock className="relative size-4" aria-hidden />
      </span>
    ),
    WAITING: (
      <span className="grid size-7 place-items-center rounded-full border border-line bg-white text-slate/60">
        <Circle className="size-3" aria-hidden />
      </span>
    ),
  }[status]

  const label = { APPROVED: 'Approved', PENDING: 'Pending', WAITING: 'Waiting' }[status]

  return (
    <motion.li variants={rowVariants} className={cn('relative items-center gap-3 py-1', mobile ? 'flex' : 'hidden sm:flex')}>
      {icon}
      <span className="text-sm font-medium text-ink">{name}</span>
      <span
        className={cn(
          'ml-auto text-xs font-semibold',
          status === 'APPROVED' && 'text-green-700',
          status === 'PENDING' && 'text-amber-700',
          status === 'WAITING' && 'text-slate',
        )}
      >
        {label}
      </span>
    </motion.li>
  )
}
