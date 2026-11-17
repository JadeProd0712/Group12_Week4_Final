import { NavLink } from 'react-router-dom'
import { motion } from 'motion/react'
import { ChevronRight, LogOut } from 'lucide-react'
import { Avatar } from '@/components/common/Brand'
import { Sheet } from '@/components/common/Overlay'
import { site } from '@/config/site'
import { fadeUp, stagger } from '@/lib/motion'
import { cn } from '@/lib/utils'

/** "More" (hamburger) — secondary pages that don't fit in the bottom bar. */
export default function MoreSheet({ open, onClose, nav, user, onLogout }) {
  return (
    <Sheet open={open} onClose={onClose} title="More" description={`${site.name} · ${site.tagline}`}>
      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-navy to-ocean p-4 text-white">
        <Avatar name={user.full_name} src={user.avatar_url} className="size-12 from-gold to-gold-dark text-base text-navy" />
        <div className="min-w-0">
          <p className="truncate font-bold">{user.full_name}</p>
          <p className="truncate text-sm text-white/80">{user.student_id ?? user.email}</p>
        </div>
      </div>

      <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="mt-4 space-y-1">
        {nav.more.map((item) => (
          <motion.li key={item.to} variants={fadeUp}>
            <NavLink
              to={item.to}
              end
              onClick={onClose}
              className={({ isActive }) =>
                cn('flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 transition-colors', isActive ? 'bg-ocean-tint' : 'hover:bg-surface')
              }
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
                <item.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-navy">{item.label}</span>
                <span className="block truncate text-sm text-slate">{item.description}</span>
              </span>
              <ChevronRight className="size-4 text-slate" aria-hidden />
            </NavLink>
          </motion.li>
        ))}
      </motion.ul>

      <button
        type="button"
        onClick={() => {
          onClose()
          onLogout()
        }}
        className="mt-3 flex h-14 w-full items-center gap-3 rounded-2xl border border-line px-3 font-semibold text-red-700 hover:bg-danger-tint"
      >
        <span className="grid size-10 place-items-center rounded-xl bg-danger-tint">
          <LogOut className="size-5" aria-hidden />
        </span>
        Log out
      </button>
    </Sheet>
  )
}
