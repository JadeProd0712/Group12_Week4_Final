import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Bell, LogOut, Menu, Search } from 'lucide-react'
import { fetchDashboard, fetchStudentSummary } from '@/api/clearance'
import { Avatar, Logo, LogoMark } from '@/components/common/Brand'
import { ConfirmDialog } from '@/components/common/Overlay'
import { NAV, titleFor } from '@/config/nav'
import { site } from '@/config/site'
import { live, useNotifications } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToast } from '@/hooks/useToast'
import { badgeCount } from '@/lib/format'
import { iconBtn } from '@/lib/styles'
import { cn } from '@/lib/utils'
import AccountMenu from './AccountMenu'
import MoreSheet from './MoreSheet'
import NotificationsSheet from './NotificationsSheet'
import PageFallback from './PageFallback'
import SearchSheet from './SearchSheet'

/**
 * The signed-in layout for both roles.
 *   < 768px   : top app bar + floating bottom nav (raised gold center action) — main target
 *   768–1023px: top app bar + slim icon rail on the left
 *   ≥ 1024px  : full navy sidebar + top bar
 */
export default function AppShell() {
  const { user } = useAuth()
  const role = user.role
  const nav = NAV[role]
  const location = useLocation()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState(null) // 'notifications' | 'more' | 'search' | null
  const [confirmLogout, setConfirmLogout] = useState(false)
  const counts = useBadgeCounts(role)
  const notifications = useNotifications()
  const unread = notifications.data?.unread ?? 0
  const title = titleFor(role, location.pathname)

  // Browser tab title, e.g. "My requests | ClearTrack" (screen readers announce it too).
  // Pages with their own detail title (like a request reference) may set it themselves.
  usePageTitle(title || undefined)

  const runAction = () => (nav.action.search ? setSheet('search') : navigate(nav.action.to))

  return (
    <div className="min-h-svh bg-surface">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>

      <Sidebar nav={nav} counts={counts} onAction={runAction} onLogout={() => setConfirmLogout(true)} user={user} />
      <NavRail nav={nav} counts={counts} onAction={runAction} onMore={() => setSheet('more')} />

      <div className="md:pl-20 lg:pl-[272px] print:pl-0">
        <TopBar
          unread={unread}
          onSearch={nav.action.search ? () => setSheet('search') : undefined}
          onBell={() => setSheet('notifications')}
          onLogout={() => setConfirmLogout(true)}
          user={user}
        />
        <main id="main" className="pb-dock md:pb-10">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <BottomNav nav={nav} counts={counts} onAction={runAction} onMore={() => setSheet('more')} moreOpen={sheet === 'more'} />

      <NotificationsSheet open={sheet === 'notifications'} onClose={() => setSheet(null)} query={notifications} role={role} />
      <MoreSheet open={sheet === 'more'} onClose={() => setSheet(null)} nav={nav} user={user} onLogout={() => setConfirmLogout(true)} />
      {nav.action.search && <SearchSheet open={sheet === 'search'} onClose={() => setSheet(null)} />}
      <LogoutDialog open={confirmLogout} onClose={() => setConfirmLogout(false)} />
    </div>
  )
}

/** Live counts for nav badges (shares the cache with the Home / Dashboard screens). */
function useBadgeCounts(role) {
  const student = useQuery({ queryKey: ['student-summary'], queryFn: fetchStudentSummary, enabled: role === 'STUDENT', ...live })
  const registrar = useQuery({ queryKey: ['registrar-dashboard'], queryFn: fetchDashboard, enabled: role === 'REGISTRAR', ...live })
  return {
    ready: student.data?.ready_count ?? 0,
    queue: registrar.data?.counts?.SUBMITTED ?? 0,
  }
}

function LogoutDialog({ open, onClose }) {
  const { logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const onConfirm = async () => {
    setLoading(true)
    try {
      await logout()
    } finally {
      setLoading(false)
      onClose()
      toast.info({ key: 'logout', title: 'You’ve been logged out.', message: 'See you again soon.' })
      navigate('/login', { replace: true })
    }
  }
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      loading={loading}
      icon={LogOut}
      title="Log out of ClearTrack?"
      description="You’ll need your Student ID or email and password to log in again."
      confirmLabel="Log out"
      loadingText="Logging out…"
    />
  )
}

function CountBadge({ value, className }) {
  const text = badgeCount(value)
  if (!text) return null
  return (
    <motion.span
      key={text}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn(
        'grid h-5 min-w-5 place-items-center rounded-full bg-rejected px-1 text-[11px] leading-none font-bold text-white ring-2 ring-white',
        className,
      )}
      aria-label={`${value} new`}
    >
      {text}
    </motion.span>
  )
}

/**
 * Top bar. It ALWAYS shows the system identity, never the page name (each page has its own header).
 *   phones / tablets : ClearTrack logo + wordmark on the left · bell + avatar on the right
 *   desktop          : the sidebar carries the brand, so the left side stays empty;
 *                      right side = (registrar) Find student · bell · name + ID · avatar
 */
function TopBar({ unread, onBell, onLogout, onSearch, user }) {
  const isStudent = user.role === 'STUDENT'
  return (
    <header className="pt-safe no-print sticky top-0 z-40 border-b border-line/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link to={NAV[user.role].home} className="flex min-w-0 items-center gap-2.5 lg:hidden" aria-label="ClearTrack home">
          <LogoMark className="size-9" />
          <span className="min-w-0 leading-tight">
            <span className="block text-[17px] font-extrabold tracking-tight text-navy">{site.name}</span>
            <span className="hidden truncate text-xs font-medium text-slate sm:block">{site.tagline}</span>
          </span>
        </Link>
        <div className="flex-1" />
        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            className="hidden h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-slate transition-colors hover:border-navy/30 hover:text-navy lg:inline-flex"
          >
            <Search className="size-4" aria-hidden />
            Find student
          </button>
        )}
        <button type="button" onClick={onBell} className={iconBtn} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell className="size-[22px]" aria-hidden />
          <CountBadge value={unread} className="absolute -top-0.5 -right-0.5" />
        </button>
        <div className="hidden min-w-0 text-right leading-tight md:block">
          <p className="max-w-44 truncate text-sm font-semibold text-navy">{user.full_name}</p>
          <p className="max-w-44 truncate text-xs text-slate">{isStudent ? user.student_id : user.role_label}</p>
        </div>
        <AccountMenu user={user} onLogout={onLogout} />
      </div>
    </header>
  )
}

/** Floating bottom tab bar (phones). Tabs left/right, raised gold action in the middle, hamburger "More" last. */
function BottomNav({ nav, counts, onAction, onMore, moreOpen }) {
  const [first, second, third] = nav.tabs
  const Action = nav.action.icon
  const keyboardOpen = useKeyboardOpen()
  // NOTE: this nav is a direct child of the shell root, never inside an animated/transformed
  // wrapper (a transform on an ancestor would make `fixed` behave like `absolute`).
  return (
    <nav
      aria-label="Main"
      className={cn(
        'no-print fixed inset-x-0 bottom-0 z-50 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] transition-[opacity,transform] duration-200 md:hidden',
        keyboardOpen && 'pointer-events-none translate-y-[140%] opacity-0',
      )}
    >
      <div className="mx-auto grid h-[68px] w-full max-w-md grid-cols-5 items-center rounded-[26px] border border-line bg-white/95 px-1.5 shadow-lift backdrop-blur-md">
        <TabLink item={first} counts={counts} />
        <TabLink item={second} counts={counts} />
        <div className="flex justify-center">
          <motion.button
            type="button"
            onClick={onAction}
            whileTap={{ scale: 0.92 }}
            className="-mt-9 grid size-[62px] place-items-center rounded-full bg-gold text-navy shadow-lift ring-[5px] ring-surface transition-colors hover:bg-gold-dark focus-visible:ring-ocean"
            aria-label={nav.action.label}
          >
            <Action className="size-7" strokeWidth={2.2} aria-hidden />
          </motion.button>
        </div>
        <TabLink item={third} counts={counts} />
        <button
          type="button"
          onClick={onMore}
          aria-expanded={moreOpen}
          className={cn('relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold transition-colors', moreOpen ? 'text-ocean' : 'text-slate hover:text-navy')}
        >
          {moreOpen && <motion.span layoutId="tab-pill" className="absolute inset-x-1 inset-y-1 rounded-2xl bg-ocean-tint" />}
          <Menu className="relative size-6" aria-hidden />
          <span className="relative">More</span>
        </button>
      </div>
    </nav>
  )
}

/**
 * True while the on-screen keyboard is up (phones), so the bottom nav can step aside.
 *
 * Two things must BOTH be true, otherwise the nav stays visible:
 *   1. the user is typing in a field (input / textarea / select / contenteditable), and
 *   2. the visible screen got much shorter than the window (the keyboard took the space).
 * Why both: on pages like the registrar dashboard the screen height also changes when charts
 * load, the address bar slides away or the page zooms — without rule 1 the nav vanished there
 * and only came back after scrolling. `vv.height * vv.scale` cancels out pinch-zoom.
 */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const isTyping = () => {
      const el = document.activeElement
      if (!el) return false
      if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
      // Buttons-like inputs (checkbox, radio, date…) don't open a text keyboard
      return el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'date', 'time', 'datetime-local', 'month', 'week'].includes(el.type)
    }
    const update = () => setOpen(isTyping() && window.innerHeight - vv.height * vv.scale > 150)
    // focusout fires before focus moves, so check again on the next frame
    const later = () => requestAnimationFrame(update)
    vv.addEventListener('resize', update)
    document.addEventListener('focusin', later)
    document.addEventListener('focusout', later)
    return () => {
      vv.removeEventListener('resize', update)
      document.removeEventListener('focusin', later)
      document.removeEventListener('focusout', later)
    }
  }, [])
  return open
}

function TabLink({ item, counts }) {
  const Icon = item.icon
  return (
    <NavLink to={item.to} end={item.end} className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold">
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="tab-pill"
              className="absolute inset-x-1 inset-y-1 rounded-2xl bg-ocean-tint"
              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
            />
          )}
          <span className="relative">
            <Icon className={cn('size-6 transition-colors', isActive ? 'text-ocean' : 'text-slate')} strokeWidth={isActive ? 2.3 : 2} aria-hidden />
            {item.badge && <CountBadge value={counts[item.badge]} className="absolute -top-1.5 -right-2.5" />}
          </span>
          <span className={cn('relative transition-colors', isActive ? 'text-ocean' : 'text-slate')}>{item.label}</span>
        </>
      )}
    </NavLink>
  )
}

/** Slim icon rail (tablets 768–1023px). */
function NavRail({ nav, counts, onAction, onMore }) {
  const Action = nav.action.icon
  return (
    <aside aria-label="Main" className="no-print fixed inset-y-0 left-0 z-40 hidden w-20 flex-col items-center gap-2 border-r border-line bg-white py-4 md:flex lg:hidden">
      <Link to={nav.home} aria-label="ClearTrack home" className="mb-2">
        <LogoMark className="size-10" />
      </Link>
      <motion.button
        type="button"
        onClick={onAction}
        whileTap={{ scale: 0.92 }}
        className="mb-2 grid size-12 place-items-center rounded-2xl bg-gold text-navy shadow-soft hover:bg-gold-dark"
        aria-label={nav.action.label}
        title={nav.action.label}
      >
        <Action className="size-6" aria-hidden />
      </motion.button>
      {nav.tabs.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} title={item.label} className="relative flex w-16 flex-col items-center gap-1 rounded-2xl py-2 text-xs font-semibold">
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="rail-pill" className="absolute inset-0 rounded-2xl bg-ocean-tint" />}
              <span className="relative">
                <item.icon className={cn('size-6', isActive ? 'text-ocean' : 'text-slate')} aria-hidden />
                {item.badge && <CountBadge value={counts[item.badge]} className="absolute -top-1.5 -right-2.5" />}
              </span>
              <span className={cn('relative', isActive ? 'text-ocean' : 'text-slate')}>{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
      <button type="button" onClick={onMore} className="mt-auto flex w-16 flex-col items-center gap-1 rounded-2xl py-2 text-xs font-semibold text-slate hover:bg-accent hover:text-navy">
        <Menu className="size-6" aria-hidden />
        More
      </button>
    </aside>
  )
}

/** Full navy sidebar (desktop ≥ 1024px). */
function Sidebar({ nav, counts, onAction, onLogout, user }) {
  const Action = nav.action.icon
  return (
    <aside aria-label="Main" className="no-print fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col bg-navy text-sidebar-foreground lg:flex">
      {/* generous side padding so the logo ring is never clipped against the screen edge */}
      <div className="px-6 pt-6 pb-5">
        <Link to={nav.home} aria-label="ClearTrack home" className="inline-flex rounded-2xl p-1 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none">
          <Logo tone="light" />
        </Link>
      </div>
      <div className="px-5">
        <motion.button
          type="button"
          onClick={onAction}
          whileTap={{ scale: 0.97 }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gold font-semibold text-navy shadow-sm transition-colors hover:bg-gold-dark"
        >
          <Action className="size-5" aria-hidden />
          {nav.action.label}
        </motion.button>
      </div>
      <nav className="mt-5 flex-1 space-y-6 overflow-y-auto px-4 pb-4">
        {nav.sections.map((section) => (
          <div key={section.title}>
            <p className="px-3 pb-2 text-xs font-bold tracking-[0.14em] text-white/55 uppercase">{section.title}</p>
            <ul className="space-y-1">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className="relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium">
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span layoutId="side-pill" className="absolute inset-0 rounded-xl bg-white/12" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
                        )}
                        {isActive && <span className="absolute top-2 bottom-2 left-0 w-1 rounded-full bg-gold" />}
                        <item.icon className={cn('relative size-5', isActive ? 'text-gold' : 'text-white/70')} aria-hidden />
                        <span className={cn('relative flex-1', isActive ? 'text-white' : 'text-white/80 hover:text-white')}>{item.label}</span>
                        {item.badge && <CountBadge value={counts[item.badge]} className="relative ring-navy" />}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl bg-white/8 p-3">
        <Avatar name={user.full_name} src={user.avatar_url} className="from-gold to-gold-dark text-navy" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{user.full_name}</p>
          <p className="truncate text-xs text-white/65">{user.student_id ?? user.role_label}</p>
        </div>
        <button type="button" onClick={onLogout} className="grid size-10 place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white" aria-label="Log out">
          <LogOut className="size-5" aria-hidden />
        </button>
      </div>
    </aside>
  )
}
