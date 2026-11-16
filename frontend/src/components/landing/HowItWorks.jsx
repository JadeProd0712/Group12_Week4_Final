import { useRef, useState } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react'
import { ClipboardCheck, Download, MailCheck, Send } from 'lucide-react'
import { Stagger, StaggerItem } from '@/components/common/Reveal'
import SectionHeading from '@/components/common/SectionHeading'
import { cn } from '@/lib/utils'

const STEPS = [
  { icon: MailCheck, title: 'Activate Account', text: 'Use the link sent to your school email and set your password.' },
  { icon: Send, title: 'Submit Request', text: 'Choose your clearance type and send it.' },
  { icon: ClipboardCheck, title: 'Offices Review', text: 'Each department approves or gives a reason.' },
  { icon: Download, title: 'Download', text: 'Get your completed clearance with a QR code.' },
]

/**
 * Vertical stepper on mobile, horizontal on desktop.
 * As you scroll through the section, the connecting line grows and each
 * step's number badge fills in turn. With reduced motion: everything is
 * shown complete right away.
 */
export default function HowItWorks() {
  const listRef = useRef(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 80%', 'end 55%'] })
  const [reached, setReached] = useState(1)

  // progress 0 → 1 lights steps 1 → 4
  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const count = STEPS.filter((_, i) => p >= (i / (STEPS.length - 1)) * 0.9).length
    setReached(Math.max(1, count))
  })

  const lit = reduceMotion ? STEPS.length : reached
  const progress = reduceMotion ? 1 : scrollYProgress

  return (
    <section id="how-it-works" className="bg-white px-5 py-16 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="How It Works"
          title="Get Cleared in"
          highlight="4 Easy Steps"
          description="From activation to download, everything happens online."
        />

        <div ref={listRef} className="mt-14">
        <Stagger as="ol" className="relative grid gap-8 lg:grid-cols-4 lg:gap-6">
          {/* gray track + ocean line that grows with scroll (vertical mobile, horizontal desktop) */}
          <span aria-hidden className="absolute top-8 bottom-8 left-8 w-px bg-line lg:hidden" />
          <motion.span
            aria-hidden
            style={{ scaleY: progress }}
            className="absolute top-8 bottom-8 left-8 w-px origin-top bg-ocean lg:hidden"
          />
          <span aria-hidden className="absolute top-8 right-[12.5%] left-[12.5%] hidden h-px bg-line lg:block" />
          <motion.span
            aria-hidden
            style={{ scaleX: progress }}
            className="absolute top-8 right-[12.5%] left-[12.5%] hidden h-px origin-left bg-ocean lg:block"
          />

          {STEPS.map(({ icon: Icon, title, text }, i) => {
            const isLit = i < lit
            return (
              <StaggerItem as="li" key={title} className="flex gap-5 lg:flex-col lg:items-center lg:text-center">
                <span
                  className={cn(
                    'relative z-10 grid size-16 shrink-0 place-items-center rounded-2xl border bg-white shadow-soft transition-colors duration-200',
                    isLit ? 'border-ocean/30 text-ocean' : 'border-line text-slate',
                  )}
                >
                  <Icon className="size-7" aria-hidden />
                  <span
                    className={cn(
                      'absolute -top-2 -right-2 rounded-full px-1.5 py-0.5 text-[11px] font-bold transition-colors duration-200',
                      isLit ? 'bg-navy text-white' : 'bg-white text-slate ring-1 ring-line',
                    )}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </span>
                <div className="pt-1 lg:pt-0">
                  <h3 className="text-lg font-bold text-ink lg:mt-4">{title}</h3>
                  <p className="mt-1 text-slate">{text}</p>
                </div>
              </StaggerItem>
            )
          })}
        </Stagger>
        </div>
      </div>
    </section>
  )
}
