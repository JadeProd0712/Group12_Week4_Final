import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { LogIn, Menu } from 'lucide-react'
import Seal from '@/components/common/Seal'
import { landingNav, site } from '@/config/site'
import { useActiveSection } from '@/hooks/useActiveSection'
import { ease } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'
import MobileMenu from './MobileMenu'

/**
 * Floating navbar. Turns solid white with a soft shadow once you scroll,
 * and a pill slides to the link of the section you're reading.
 * Desktop: all links + "Log in". Mobile/tablet: hamburger → bottom sheet.
 */
export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const active = useActiveSection(landingNav.map((link) => link.id))
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
        <nav
          aria-label="Main"
          className={cn(
            'mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 rounded-2xl border px-3 sm:px-4',
            'transition-[background-color,box-shadow,border-color] duration-200',
            scrolled ? 'border-line bg-white shadow-soft' : 'border-transparent bg-transparent',
          )}
        >
          <a href="#top" className="flex min-h-12 items-center gap-3 rounded-xl pr-2">
            <Seal className="size-9" />
            <span className="leading-tight">
              <span className="block text-[17px] font-bold text-navy">{site.name}</span>
              <span className="block text-xs text-slate">{site.tagline}</span>
            </span>
          </a>

          <ul className="hidden items-center gap-1 lg:flex">
            {landingNav.map((link) => (
              <li key={link.id}>
                <a
                  href={`#${link.id}`}
                  aria-current={active === link.id ? 'location' : undefined}
                  className={cn(
                    'relative block rounded-full px-3.5 py-2 text-sm font-medium transition-colors duration-200',
                    active === link.id ? 'text-navy' : 'text-slate hover:text-navy',
                  )}
                >
                  {active === link.id && (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="absolute inset-0 rounded-full bg-accent"
                      transition={{ type: 'tween', duration: 0.25, ease }}
                    />
                  )}
                  <span className="relative">{link.label}</span>
                </a>
              </li>
            ))}
          </ul>

          <Link to="/login" className={cn(btn.gold, 'hidden h-11 px-6 lg:inline-flex')}>
            <LogIn className="size-4" aria-hidden /> Log in
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            className="grid size-12 place-items-center rounded-xl border border-line bg-white text-navy lg:hidden"
          >
            <Menu className="size-5" />
          </button>
        </nav>
      </header>

      <MobileMenu open={menuOpen} onClose={closeMenu} active={active} />
    </>
  )
}
