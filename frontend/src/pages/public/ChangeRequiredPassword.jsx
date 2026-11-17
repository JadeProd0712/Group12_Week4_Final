import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { changeRequiredPassword } from '@/api/auth'
import AuthLayout from '@/components/auth/AuthLayout'
import FullPageLoader from '@/components/common/FullPageLoader'
import { PasswordField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import PasswordStrength, { PASSWORD_RULES } from '@/components/common/PasswordStrength'
import { homeFor } from '@/config/roles'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { fadeUp } from '@/lib/motion'
import { btn } from '@/lib/styles'

/**
 * /change-password — after the registrar gave a TEMPORARY password. No menus, no bottom nav:
 * the student must choose their own password first (the server blocks everything else too).
 */
export default function ChangeRequiredPassword() {
  const { status, user, updateUser, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ new_password: '', confirm_password: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  if (status === 'loading') return <FullPageLoader />
  if (status !== 'authenticated' || !user) return <Navigate to="/login" replace />
  if (!user.must_change_password) return <Navigate to={homeFor(user.role)} replace />

  const submit = async (e) => {
    e.preventDefault()
    if (saving) return
    const found = {}
    if (!PASSWORD_RULES.every((r) => r.test(form.new_password))) found.new_password = 'Meet all the password rules below.'
    if (form.confirm_password !== form.new_password) found.confirm_password = 'Passwords don’t match.'
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    try {
      const next = await changeRequiredPassword(form)
      const { access: _access, ...fresh } = next // eslint-disable-line no-unused-vars
      updateUser(fresh)
      toast.success({ key: 'pw-required', title: 'Password set', message: 'Welcome back! You can use ClearTrack now.' })
      navigate(homeFor(fresh.role), { replace: true })
    } catch (error) {
      const data = error?.response?.data ?? {}
      setErrors({ new_password: data.new_password?.[0], confirm_password: data.confirm_password?.[0] })
      toast.error({ key: 'pw-required', title: 'Couldn’t set your password', message: describeError(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <AuthLayout title="Set your new password" panelTitle="One step before you continue." panelText="The Registrar’s Office gave you a temporary password. Choose your own so only you know it." back={null}>
      <motion.div variants={fadeUp}>
        <span className="grid size-14 place-items-center rounded-2xl bg-ocean-tint text-ocean">
          <KeyRound className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl font-extrabold tracking-[-0.01em] text-navy">Set your new password</h1>
        <p className="mt-2 text-slate">Hi {user.first_name || 'there'}! You logged in with a temporary password. Choose your own to continue.</p>
      </motion.div>
      <motion.form variants={fadeUp} noValidate onSubmit={submit} className="mt-7 rounded-3xl border border-line bg-white p-5 shadow-soft sm:p-7">
        <PasswordField id="new_password" label="New password" required autoComplete="new-password" value={form.new_password} error={errors.new_password}
          onChange={(e) => setForm((f) => ({ ...f, new_password: e.target.value }))} />
        <PasswordStrength password={form.new_password} className="mt-3" />
        <PasswordField id="confirm_password" className="mt-5" label="Confirm new password" required autoComplete="new-password" value={form.confirm_password} error={errors.confirm_password}
          onChange={(e) => setForm((f) => ({ ...f, confirm_password: e.target.value }))} />
        <LoadingButton type="submit" icon={ShieldCheck} loading={saving} loadingText="Saving…" className="mt-7 w-full">
          Save and continue
        </LoadingButton>
      </motion.form>
      <motion.div variants={fadeUp} className="mt-4 text-center">
        <button type="button" className={`${btn.ghost} h-11 px-4 text-sm`} onClick={() => logout().then(() => navigate('/login', { replace: true }))}>
          <LogOut className="size-4" aria-hidden /> Log out
        </button>
      </motion.div>
    </AuthLayout>
  )
}
