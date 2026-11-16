import { Mail, MapPin } from 'lucide-react'
import Seal from '@/components/common/Seal'
import { site } from '@/config/site'

const YEAR = new Date().getFullYear()

const LINK_GROUPS = [
  {
    title: 'About',
    links: [
      { label: 'Why ' + site.name, href: '#problem' },
      { label: 'How It Works', href: '#how-it-works' },
      { label: 'Features', href: '#features' },
    ],
  },
  {
    title: 'Support',
    links: [
      { label: 'FAQ', href: '#faq' },
      { label: 'Security', href: '#security' },
    ],
  },
]

export default function Footer() {
  return (
    // extra bottom padding on mobile so the sticky bar never covers the footer
    <footer id="contact" className="bg-ink px-5 pt-16 pb-28 text-white/70 md:pb-10">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.6fr_1fr_1fr_1.4fr]">
        <div>
          <div className="flex items-center gap-3">
            <Seal className="size-10 ring-offset-ink" />
            <span className="text-lg font-bold text-white">{site.name}</span>
          </div>
          <p className="mt-3 max-w-xs text-sm">{site.description}</p>
        </div>

        {LINK_GROUPS.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <p className="text-sm font-bold text-white">{group.title}</p>
            <ul className="mt-3 space-y-1">
              {group.links.map((link) => (
                <li key={link.label}>
                  <a href={link.href} className="inline-flex min-h-10 items-center text-sm hover:text-white">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div>
          <p className="text-sm font-bold text-white">Contact</p>
          <ul className="mt-3 space-y-1 text-sm">
            <li>
              <a href={`mailto:${site.email}`} className="inline-flex min-h-10 items-center gap-2.5 hover:text-white">
                <Mail className="size-4 text-gold" aria-hidden /> {site.email}
              </a>
            </li>
            <li className="inline-flex min-h-10 items-center gap-2.5">
              <MapPin className="size-4 text-gold" aria-hidden /> {site.location}
            </li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-12 max-w-6xl border-t border-white/10 pt-6 text-xs">
        © {YEAR} {site.name}
      </div>
    </footer>
  )
}
