import { Link } from 'react-router-dom'
import { Check, Clock, KeyRound, LogIn, MonitorSmartphone } from 'lucide-react'
import ProgressRing from '@/components/common/ProgressRing'
import Reveal from '@/components/common/Reveal'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

export default function CTA() {
  return (
    <section className="bg-surface px-5 py-16 lg:py-24">
      <Reveal className="mx-auto max-w-6xl">
        <div className="relative grid items-center gap-8 overflow-hidden rounded-3xl bg-gradient-to-br from-navy via-navy to-ocean p-8 text-white sm:p-12 lg:grid-cols-[1.4fr_1fr]">
          <span aria-hidden className="absolute -top-20 -left-20 size-72 rounded-full border border-white/10" />
          <span aria-hidden className="absolute -right-10 -bottom-32 size-96 rounded-full border border-white/10" />

          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold">
              <MonitorSmartphone className="size-4 text-gold" aria-hidden /> Available on any device
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-[-0.01em] sm:text-4xl">Start Your Clearance Today</h2>
            <p className="mt-3 max-w-md text-white/75">
              Log in with your Student ID and track every office in one place.
            </p>
            <div id="cta-actions" className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/login" className={cn(btn.gold, 'h-14 w-full sm:w-auto sm:px-8')}>
                <LogIn className="size-4" aria-hidden /> Log in
              </Link>
              <Link to="/activate" className={cn(btn.outlineLight, 'h-14 w-full sm:w-auto sm:px-7')}>
                <KeyRound className="size-4" aria-hidden /> Activate your account
              </Link>
            </div>
          </div>

          {/* SAMPLE CONTENT: progress card, fully inside the banner (desktop only) */}
          <div aria-hidden className="relative hidden justify-self-end lg:block">
            <div className="w-72 rounded-2xl bg-white p-6 text-ink shadow-lift">
              <p className="text-sm font-bold text-navy">My Clearance</p>
              <div className="mt-4 flex justify-center">
                <ProgressRing value={5} total={7} caption="approved" size={120} stroke={10} />
              </div>
              <ul className="mt-5 space-y-2.5 text-sm">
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
        </div>
      </Reveal>
    </section>
  )
}
