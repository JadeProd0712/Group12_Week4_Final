import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, CircleHelp, Clock, Mail, MapPin, Phone } from 'lucide-react'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import { STATUS, TONE, TRACK } from '@/config/status'
import { useSite } from '@/hooks/useSite'
import { cn } from '@/lib/utils'

const FAQ = [
  {
    q: 'Who can use ClearTrack?',
    a: 'Graduating and transferring students of the school. The Registrar’s Office creates your account from the school roster, so there is no sign-up.',
  },
  {
    q: 'Is everything paperless?',
    a: 'Requests, tracking, checking and records are online. Signatures (Program Head, Librarian, subject teachers and others) are still collected on your printed form, then you return it to the Registrar.',
  },
  {
    q: 'What is the difference between Under Review and Approved?',
    a: 'Under Review means the Registrar received your signed form and is checking each requirement. Approved means every requirement is verified and your document is being prepared.',
  },
  {
    q: 'My request says “Needs Revision”. What do I do?',
    a: 'Open the request and read the Registrar’s reason. Fix it on your form (for example, a missing signature), then tap Resubmit and bring the form back.',
  },
  {
    q: 'When can I claim my document?',
    a: 'When the status is Ready for Claim, the claim date appears on the request and in Claims. Bring a valid ID and your reference number.',
  },
  {
    q: 'I forgot my password.',
    a: 'On the login page, tap “Forgot password?” and enter your Student ID. We’ll email a reset link to the school email on file.',
  },
]

export default function Help() {
  const site = useSite() // office details from the server (the registrar can edit them)
  const [open, setOpen] = useState(0)
  return (
    <Page width="form">
      <PageHeader eyebrow="Support" title="Help &" highlight="FAQ" description="How clearance works and who to contact." />

      <SectionCard title="How a request moves" icon={CircleHelp}>
        <ol className="space-y-3">
          {TRACK.map((code, i) => {
            const meta = STATUS[code]
            return (
              <li key={code} className="flex gap-3">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', TONE[meta.tone].soft)}>
                  <meta.icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-navy">
                    {i + 1}. {meta.label}
                  </p>
                  <p className="text-sm text-slate">{meta.next}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </SectionCard>

      <section className="space-y-2" aria-label="Frequently asked questions">
        {FAQ.map((item, i) => {
          const isOpen = open === i
          return (
            <div key={item.q} className={cn('rounded-2xl border bg-white transition-colors', isOpen ? 'border-ocean/30 bg-ocean-tint' : 'border-line')}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : i)}
                aria-expanded={isOpen}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left font-semibold text-navy"
              >
                <span className="flex-1">{item.q}</span>
                <ChevronDown className={cn('size-5 shrink-0 text-slate transition-transform duration-200', isOpen && 'rotate-180')} aria-hidden />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                    <p className="px-4 pb-4 text-slate">{item.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </section>

      <SectionCard title={site.office} description={site.school} icon={MapPin}>
        <ul className="space-y-1">
          <ContactRow icon={Phone} label="Telephone" value={site.phone} href={`tel:${site.phone.replace(/[^\d+]/g, '')}`} />
          <ContactRow icon={Mail} label="Email" value={site.email} href={`mailto:${site.email}`} />
          <ContactRow icon={MapPin} label="Address" value={site.address} />
          <ContactRow icon={Clock} label="Office hours" value={site.hours} />
        </ul>
      </SectionCard>
    </Page>
  )
}

function ContactRow({ icon: Icon, label, value, href }) {
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
        <Icon className="size-5" aria-hidden />
      </span>
      <span>
        <span className="block text-xs font-bold tracking-wide text-slate uppercase">{label}</span>
        <span className={cn('block', href ? 'font-semibold text-ocean' : 'text-ink')}>{value}</span>
      </span>
    </>
  )
  return (
    <li>
      {href ? (
        <a href={href} className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 hover:bg-surface">
          {body}
        </a>
      ) : (
        <div className="flex min-h-14 items-center gap-3">{body}</div>
      )}
    </li>
  )
}
