import { Activity, BellRing, History, MessageSquareWarning, QrCode, Smartphone } from 'lucide-react'
import Reveal from '@/components/common/Reveal'
import SectionHeading from '@/components/common/SectionHeading'

const TINTS = {
  ocean: 'bg-ocean/10 text-ocean',
  gold: 'bg-gold/20 text-gold-ink',
  red: 'bg-rejected/10 text-red-600',
  green: 'bg-approved/12 text-green-700',
}

const FEATURES = [
  { icon: Activity, tint: 'ocean', title: 'Real-time Tracking', text: 'See each office’s decision the moment it happens.' },
  { icon: BellRing, tint: 'gold', title: 'Instant Notifications', text: 'Get notified when your status changes.' },
  { icon: MessageSquareWarning, tint: 'red', title: 'Clear Rejection Reasons', text: 'Know exactly what to settle and where.' },
  { icon: History, tint: 'green', title: 'Clearance History', text: 'All your past requests in one place.' },
  { icon: QrCode, tint: 'ocean', title: 'QR Verification', text: 'Anyone can scan to confirm it’s genuine.' },
  { icon: Smartphone, tint: 'gold', title: 'Works on Any Device', text: 'Phone, tablet or computer. No app needed.' },
]

export default function Features() {
  return (
    <section id="features" className="bg-surface px-5 py-16 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Features"
          title="Everything You Need,"
          highlight="In One Place"
          description="Simple, secure and accessible on any device."
        />

        <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, tint, title, text }, i) => (
            <Reveal key={title} delay={(i % 3) * 0.08}>
              <div className="h-full rounded-2xl border border-line bg-white p-4 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-ocean/30 hover:shadow-lift sm:p-6">
                <span className={`grid size-11 place-items-center rounded-xl sm:size-12 ${TINTS[tint]}`}>
                  <Icon className="size-5 sm:size-6" aria-hidden />
                </span>
                <h3 className="mt-4 text-[15px] font-bold text-ink sm:text-lg">{title}</h3>
                <p className="mt-1 text-sm text-slate sm:text-[15px]">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
