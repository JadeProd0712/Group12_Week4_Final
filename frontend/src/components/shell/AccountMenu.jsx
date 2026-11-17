import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, LogOut, Settings, User } from 'lucide-react'
import { Avatar } from '@/components/common/Brand'
import { Sheet } from '@/components/common/Overlay'
import { NAV } from '@/config/nav'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'

/**
 * Avatar button in the top bar.
 * Phones: opens a bottom sheet. Tablet/desktop: a small dropdown under the avatar.
 * Contains: who is signed in, View profile, Settings, Log out.
 */
export default function AccountMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const wrapRef = useRef(null)
  const base = NAV[user.role].home

  // Close the dropdown on outside click / Escape
  useEffect(() => {
    if (!open || !isDesktop) return
    const onDown = (e) => wrapRef.current && !wrapRef.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, isDesktop])

  const items = [
    { to: `${base}/profile`, label: 'View profile', icon: User },
    { to: `${base}/settings`, label: 'Settings', icon: Settings },
  ]

  const body = (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-surface p-3">
        <Avatar name={user.full_name} src={user.avatar_url} className="size-12 text-base" />
        <div className="min-w-0">
          <p className="truncate font-bold text-navy">{user.full_name}</p>
          <p className="truncate text-sm text-slate">{user.student_id ?? user.email}</p>
          <span className="mt-1 inline-flex rounded-full bg-ocean-tint px-2 py-0.5 text-xs font-semibold text-ocean">
            {user.role_label}
          </span>
        </div>
      </div>
      <ul className="mt-2 space-y-1">
        {items.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              onClick={() => setOpen(false)}
              className="flex h-12 items-center gap-3 rounded-xl px-3 font-semibold text-navy hover:bg-accent"
            >
              <item.icon className="size-5 text-ocean" aria-hidden />
              <span className="flex-1">{item.label}</span>
              <ChevronRight className="size-4 text-slate" aria-hidden />
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onLogout()
            }}
            className="flex h-12 w-full items-center gap-3 rounded-xl px-3 font-semibold text-red-700 hover:bg-danger-tint"
          >
            <LogOut className="size-5" aria-hidden />
            Log out
          </button>
        </li>
      </ul>
    </>
  )

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={cn('rounded-full transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-2', open && 'ring-2 ring-ocean/30')}
      >
        <Avatar name={user.full_name} src={user.avatar_url} />
      </button>

      {isDesktop ? (
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="absolute top-full right-0 z-50 mt-2 w-80 origin-top-right rounded-3xl border border-line bg-white p-3 shadow-lift"
              role="menu"
            >
              {body}
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <Sheet open={open} onClose={() => setOpen(false)} title="Account">
          {body}
        </Sheet>
      )}
    </div>
  )
}
