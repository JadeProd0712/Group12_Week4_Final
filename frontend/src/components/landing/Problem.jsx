import { ArrowRight, BellRing, Clock, FileX2, HelpCircle, LayoutDashboard, QrCode, ShieldCheck } from 'lucide-react'
import Reveal, { Stagger, StaggerItem } from '@/components/common/Reveal'
import SectionHeading from '@/components/common/SectionHeading'
import { site } from '@/config/site'

const PROBLEMS = [
  {
    icon: Clock,
    title: 'Going office to office',
    text: 'Hours spent waiting in line at every department.',
  },
  {
    icon: FileX2,
    title: 'Paper forms that get lost',
    text: 'Redundant paperwork, missing signatures and slow approvals.',
  },
  {
    icon: HelpCircle,
    title: 'Not knowing your status',
    text: 'No way to check which office approved or rejected you.',
  },
]

// Decorative icon cluster that balances the Solution banner on desktop
const CLUSTER = [LayoutDashboard, BellRing, QrCode, ShieldCheck]

export default function Problem() {
  return (
    <section id="problem" className="bg-white px-5 py-16 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="The Problem"
          title="Clearance,"
          highlight="Made Hard."
          description="Students lose days walking from office to office just to get a signature."
        />

        <Stagger className="mt-12 grid gap-4 md:grid-cols-3">
          {PROBLEMS.map(({ icon: Icon, title, text }) => (
            <StaggerItem key={title} className="h-full rounded-2xl border border-rejected/20 bg-danger-tint p-6">
              <span className="grid size-12 place-items-center rounded-xl bg-rejected/10 text-red-600">
                <Icon className="size-6" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-bold text-ink">{title}</h3>
              <p className="mt-1.5 text-slate">{text}</p>
            </StaggerItem>
          ))}
        </Stagger>

        {/* The solution banner */}
        <Reveal className="mt-12">
          <div className="relative grid items-center gap-8 overflow-hidden rounded-3xl bg-gradient-to-br from-navy via-navy to-ocean p-8 text-white sm:p-12 lg:grid-cols-[1.6fr_1fr]">
            <span aria-hidden className="absolute -top-16 -right-16 size-64 rounded-full border border-white/10" />
            <span aria-hidden className="absolute -bottom-24 -left-10 size-72 rounded-full border border-white/10" />

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold">
                <ArrowRight className="size-4 text-gold" aria-hidden /> The Solution
              </span>
              <h3 className="mt-4 max-w-2xl text-2xl leading-snug font-bold sm:text-3xl">
                {site.name} brings every clearance step into one secure dashboard.
              </h3>
              <p className="mt-3 text-white/75">Check your status anytime. No more waiting in line.</p>
            </div>

            <div aria-hidden className="relative hidden grid-cols-2 gap-3 justify-self-end lg:grid">
              {CLUSTER.map((Icon, i) => (
                <span
                  key={i}
                  className={
                    'grid size-20 place-items-center rounded-2xl border border-white/15 ' +
                    (i === 0 ? 'bg-white text-navy shadow-lift' : 'bg-white/10 text-white')
                  }
                >
                  <Icon className="size-8" />
                </span>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
