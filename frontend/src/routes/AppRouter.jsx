import { Route, Routes } from 'react-router-dom'
import Landing from '@/pages/public/Landing'
import Login from '@/pages/public/Login'
import NotFound from '@/pages/public/NotFound'
import SignedInPlaceholder from '@/pages/public/SignedInPlaceholder'

// TEMPORARY until the Activate / Forgot Password screens are built.
// There is no /register: students don't sign up — the school creates accounts.
const comingSoon = <NotFound title="Coming soon" message="This page is being built in a later step." />

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/activate" element={comingSoon} />
      <Route path="/forgot-password" element={comingSoon} />

      {/* TEMPORARY role landing pages (Step C adds real protection + the dashboard shell) */}
      <Route path="/admin" element={<SignedInPlaceholder area="Super Admin" />} />
      <Route path="/staff" element={<SignedInPlaceholder area="Department Staff" />} />
      <Route path="/registrar" element={<SignedInPlaceholder area="Registrar" />} />
      <Route path="/student" element={<SignedInPlaceholder area="Student" />} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
