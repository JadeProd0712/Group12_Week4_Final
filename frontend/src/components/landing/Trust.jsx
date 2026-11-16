import { KeyRound, MailCheck, ScrollText, ShieldCheck, UserCog } from 'lucide-react'
import Reveal from '@/components/common/Reveal'
import SectionHeading from '@/components/common/SectionHeading'

const ITEMS = [
  { icon: UserCog, title: 'Role-based Access', text: 'Each role sees only what it needs.' },
  { icon: ScrollText, title: 'Activity Logs', text: 'Every approval and change is recorded.' },
  { icon: MailCheck, title: 'Email Verification', text: 'Accounts are confirmed by email.' },
  { icon: KeyRound, title: 'Secure Password Reset', text: 'Reset links expire and work only once.' },
]

export default function Trust() {
  return (
    <section id="security" className="bg-surface px-5 py-16 lg:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading
            align="left"
            eyebrow="Trust & Security"
            title="Your Data is"
            highlight="Safe With Us"
            description="Built with role-based access and a complete activity log."
          />
          <Reveal className="mt-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-ocean/15 bg-ocean/8 px-4 py-2 text-sm font-semibold text-ocean">
              <ShieldCheck className="size-4" aria-hidden />
              Data Privacy Act Compliant
            </span>
          </Reveal>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {ITEMS.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={i * 0.08}>
              <div className="h-full rounded-2xl border border-line bg-white p-5 shadow-soft">
                <span className="grid size-11 place-items-center rounded-xl bg-navy/8 text-navy">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-3 font-bold text-ink">{title}</h3>
                <p className="mt-1 text-sm text-slate">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
