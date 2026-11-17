import { Navigate, Outlet } from 'react-router-dom'
import FullPageLoader from '@/components/common/FullPageLoader'
import { homeFor } from '@/config/roles'
import { useAuth } from '@/hooks/useAuth'

/**
 * Lets a page open only for the right role.
 * Not logged in → /login. Wrong role → their own area.
 * (Django checks the role again on every API call — this is only for navigation.)
 */
export default function ProtectedRoute({ role }) {
  const { status, user } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  if (status !== 'authenticated' || !user) return <Navigate to="/login" replace />
  // temporary password from the registrar: nothing else opens until they choose their own
  if (user.must_change_password) return <Navigate to="/change-password" replace />
  if (role && user.role !== role) return <Navigate to={homeFor(user.role)} replace />
  return <Outlet />
}
