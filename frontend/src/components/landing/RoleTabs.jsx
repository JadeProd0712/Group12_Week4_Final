import { useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check } from 'lucide-react'
import Seal from '@/components/common/Seal'
import ProgressRing from '@/components/common/ProgressRing'
import Reveal from '@/components/common/Reveal'
import SectionHeading from '@/components/common/SectionHeading'
import StatusBadge from '@/components/common/StatusBadge'
import { cn } from '@/lib/utils'

// SAMPLE CONTENT for the landing page previews only — not real records.
const ROLES = [
  {
    id: 'student',
    label: 'Student',
    bullets: ['See your status instantly', 'Know why an office rejected you', 'Download your clearance'],
    Preview: StudentPreview,
  },
  {
    id: 'staff',
    label: 'Department Staff',
    shortLabel: 'Staff',
    bullets: ['See only your office’s requests', 'Approve or reject with a reason', 'Every action is logged'],
    Preview: StaffPreview,
  },
  {
    id: 'registrar',
    label: 'Registrar',
    bullets: ['Monitor every office in one view', 'Spot delays early', 'Give the final verification'],
    Preview: RegistrarPreview,
  },
]

export default function RoleTabs() {
  const [activeId, setActiveId] = useState('student')
  const reduceMotion = useReducedMotion()
  const tabRefs = useRef([])
  const active = ROLES.find((role) => role.id === activeId)

  // Keyboard support for tabs: ← → move between tabs, Home/End jump to ends.
  const onTabKeyDown = (e) => {
    const index = ROLES.findIndex((role) => role.id === activeId)
    const next = {
      ArrowRight: (index + 1) % ROLES.length,
      ArrowLeft: (index - 1 + ROLES.length) % ROLES.length,
      Home: 0,
      End: ROLES.length - 1,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setActiveId(ROLES[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <section className="bg-white px-5 py-16 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow="See It In Action" title="One System," highlight="Built for Everyone" />

        {/* Tab switcher */}
        <Reveal className="mt-10 flex justify-center">
          <div
            role="tablist"
            aria-label="User roles"
            onKeyDown={onTabKeyDown}
            className="grid w-full max-w-lg grid-cols-3 rounded-full border border-line bg-surface p-1.5"
          >
            {ROLES.map((role, i) => (
              <button
                key={role.id}
                ref={(el) => (tabRefs.current[i] = el)}
                role="tab"
                id={`tab-${role.id}`}
                aria-selected={activeId === role.id}
                aria-controls={`panel-${role.id}`}
                tabIndex={activeId === role.id ? 0 : -1}
                onClick={() => setActiveId(role.id)}
                className={cn(
                  'relative h-11 rounded-full text-sm font-semibold transition-colors duration-200',
                  activeId === role.id ? 'text-white' : 'text-slate hover:text-navy',
                )}
              >
                {activeId === role.id && (
                  <motion.span
                    layoutId="role-pill"
                    className="absolute inset-0 rounded-full bg-navy"
                    transition={{ type: 'tween', duration: reduceMotion ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                {/* short label on small phones so it fits without scrolling */}
                <span className="relative sm:hidden">{role.shortLabel ?? role.label}</span>
                <span className="relative hidden sm:inline">{role.label}</span>
              </button>
            ))}
          </div>
        </Reveal>

        <div
          role="tabpanel"
          id={`panel-${active.id}`}
          aria-labelledby={`tab-${active.id}`}
          className="mt-10 grid items-center gap-10 lg:grid-cols-[1.4fr_1fr]"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="flex gap-4 rounded-2xl border border-line bg-white p-4 shadow-lift sm:p-5"
            >
              {/* mini navy sidebar, like the real dashboard (tablet/desktop) */}
              <div aria-hidden className="hidden w-12 shrink-0 flex-col items-center gap-3 rounded-xl bg-navy py-4 sm:flex">
                <Seal className="size-7 ring-1 ring-offset-1 ring-offset-navy" />
                <span className="mt-2 size-7 rounded-lg bg-gold" />
                <span className="size-7 rounded-lg bg-white/15" />
                <span className="size-7 rounded-lg bg-white/15" />
                <span className="size-7 rounded-lg bg-white/15" />
              </div>
              <div className="min-w-0 flex-1 p-1">
                <active.Preview />
              </div>
            </motion.div>
          </AnimatePresence>

          <ul className="space-y-4">
            {active.bullets.map((bullet) => (
              <li key={bullet} className="flex items-center gap-3 text-lg font-semibold text-ink">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-approved/12 text-green-700">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function PreviewHeader({ title, subtitle }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-line pb-3">
      <p className="font-bold text-navy">{title}</p>
      <p className="text-xs text-slate">{subtitle}</p>
    </div>
  )
}

function StudentPreview() {
  const updates = [
    { office: 'Finance', status: 'APPROVED', time: '2 min ago' },
    { office: 'Registrar', status: 'PENDING', time: 'Today' },
    { office: 'Laboratory', status: 'REJECTED', time: 'Yesterday', note: 'Return borrowed equipment' },
  ]
  return (
    <>
      <PreviewHeader title="My Clearance" subtitle="Graduating · 2nd Sem" />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <ProgressRing value={5} total={7} caption="approved" size={120} stroke={10} />
        <div className="flex-1">
          <p className="text-xs font-bold tracking-[0.14em] text-slate uppercase">Recent updates</p>
          <ul className="mt-2 divide-y divide-line">
            {updates.map((u) => (
              <li key={u.office} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{u.office}</p>
                  <p className="truncate text-xs text-slate">{u.note ?? u.time}</p>
                </div>
                <StatusBadge status={u.status} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}

function StaffPreview() {
  const queue = ['Juan Dela Cruz', 'Maria Santos', 'Paolo Garcia', 'Ana Reyes']
  return (
    <>
      <PreviewHeader title="Library · Pending approvals" subtitle="4 waiting" />
      <ul className="space-y-2">
        {queue.map((name) => (
          <li key={name} className="flex items-center gap-3 rounded-xl border border-line p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ocean/10 text-sm font-bold text-ocean">
              {name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{name}</p>
              <p className="text-xs text-slate">BS Information Technology · 4th year</p>
            </div>
            <span className="hidden gap-1.5 sm:flex">
              <span className="rounded-full bg-approved/12 px-3 py-1 text-xs font-semibold text-green-700">Approve</span>
              <span className="rounded-full bg-rejected/10 px-3 py-1 text-xs font-semibold text-red-700">Reject</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function RegistrarPreview() {
  const stats = [
    { label: 'In progress', value: 128 },
    { label: 'For verification', value: 14 },
    { label: 'Completed', value: 342 },
  ]
  const ready = ['Juan Dela Cruz', 'Maria Santos', 'Ana Reyes']
  return (
    <>
      <PreviewHeader title="Final verification" subtitle="This semester" />
      <dl className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-surface p-3 text-center">
            <dd className="text-xl font-extrabold text-navy">{s.value}</dd>
            <dt className="text-[11px] font-medium text-slate">{s.label}</dt>
          </div>
        ))}
      </dl>
      <ul className="mt-4 divide-y divide-line">
        {ready.map((name, i) => (
          <li key={name} className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-sm font-semibold text-ink">{name}</span>
            <StatusBadge status={i === 0 ? 'COMPLETED' : 'PENDING'} label={i === 0 ? 'Verified' : 'All offices approved'} />
          </li>
        ))}
      </ul>
    </>
  )
}
