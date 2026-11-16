import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Loader2, LogOut } from 'lucide-react'
import FullPageLoader from '@/components/common/FullPageLoader'
import Seal from '@/components/common/Seal'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * TEMPORARY (Step B only): proves login + role redirect work.
 * Step C replaces this with the real ProtectedRoute + DashboardShell.
 */
export default function SignedInPlaceholder({ area }) {
  const { user, status, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)

  if (status === 'loading') return <FullPageLoader />
  if (status !== 'authenticated') return <Navigate to="/login" replace />

  const onLogout = async () => {
    setLeaving(true)
    await logout()
    toast.info({ title: 'You’ve been logged out.' })
    navigate('/login', { replace: true })
  }

  return (
    <main className="grid min-h-svh place-items-center bg-surface bg-dots px-5">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-soft">
        <Seal className="mx-auto size-12" />
        <p className="mt-5 text-xs font-bold tracking-[0.2em] text-ocean uppercase">{area} area</p>
        <h1 className="mt-2 text-2xl font-extrabold text-navy">Signed in as {user.full_name}</h1>
        <p className="mt-1 text-slate">
          Role: <span className="font-semibold text-ink">{user.role_label}</span>
        </p>
        <p className="mt-4 text-sm text-slate">Temporary page. The real dashboard shell comes in Step C.</p>
        <button type="button" onClick={onLogout} disabled={leaving} className={cn(btn.outline, 'mt-6 w-full')}>
          {leaving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
          {leaving ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </main>
  )
}
