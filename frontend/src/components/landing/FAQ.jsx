import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import SectionHeading from '@/components/common/SectionHeading'
import { site } from '@/config/site'
import { cn } from '@/lib/utils'

const QUESTIONS = [
  {
    q: 'Who can use ClearPath?',
    a: 'Only enrolled students. The school creates your account using your Student ID, then you activate it from the link sent to your school email. Staff and registrar accounts are also created by the school.',
  },
  {
    q: 'What if an office rejects my clearance?',
    a: 'You’ll see the office’s reason on your dashboard. Settle the requirement, and the office can review and approve it again.',
  },
  {
    q: 'How do I know when something changes?',
    a: 'Your dashboard updates automatically, and you get a notification each time an office approves or rejects your request.',
  },
  {
    q: 'Can I use it on my phone?',
    a: `Yes. ${site.name} works on any phone, tablet or computer with a web browser. There’s no app to install.`,
  },
  {
    q: 'How do I download my clearance?',
    a: 'Once every office and the Registrar approve it, a Download button appears. Your clearance includes a QR code that anyone can scan to verify it.',
  },
]

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState(0)

  return (
    <section id="faq" className="bg-white px-5 py-16 lg:py-24">
      <div className="mx-auto max-w-3xl">
        <SectionHeading eyebrow="FAQ" title="Frequently Asked" highlight="Questions" />

        <div className="mt-10 space-y-3">
          {QUESTIONS.map((item, i) => (
            <FaqItem
              key={item.q}
              {...item}
              open={openIndex === i}
              onToggle={() => setOpenIndex(openIndex === i ? -1 : i)}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

function FaqItem({ q, a, open, onToggle }) {
  const id = useId()
  const reduceMotion = useReducedMotion()

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border transition-colors duration-200',
        open ? 'border-ocean/20 bg-ocean-tint' : 'border-line bg-white',
      )}
    >
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={id}
          className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-ink"
        >
          {q}
          <ChevronDown
            aria-hidden
            className={cn('size-5 shrink-0 text-slate transition-transform duration-200', open && 'rotate-180 text-ocean')}
          />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="px-5 pb-5 text-slate">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
