import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'
import { Bell, KeyRound, Save } from 'lucide-react'
import { changePassword } from '@/api/auth'
import { Switch } from '@/components/common/Controls'
import { PasswordField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import PasswordStrength from '@/components/common/PasswordStrength'
import OfficeSettings from '@/components/profile/OfficeSettings'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { applyFieldErrors, describeError } from '@/lib/errors'

const schema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    new_password: z.string().min(8, 'Use at least 8 characters.'),
    confirm_password: z.string().min(1, 'Type the new password again.'),
  })
  .refine((v) => v.new_password === v.confirm_password, { path: ['confirm_password'], message: 'Passwords don’t match.' })

const PREF_KEY = 'cleartrack:toast-updates'

/** Settings (both roles): change password + a per-device preference. */
export default function Settings() {
  const toast = useToast()
  const { user } = useAuth()
  const [liveToasts, setLiveToasts] = useState(() => {
    try {
      return localStorage.getItem(PREF_KEY) !== 'off'
    } catch {
      return true
    }
  })
  const { register, handleSubmit, reset, setError, watch, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  })

  const mutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      reset()
      toast.success({ title: 'Password changed', message: 'Other devices were signed out for your safety.' })
    },
    onError: (error) => {
      applyFieldErrors(error, setError, ['current_password', 'new_password', 'confirm_password'])
      toast.error({ title: 'Couldn’t change password', message: describeError(error) })
    },
  })

  const savePref = (value) => {
    setLiveToasts(value)
    try {
      localStorage.setItem(PREF_KEY, value ? 'on' : 'off')
    } catch {
      /* private mode: preference just won't persist */
    }
    toast.info({ key: 'pref', title: value ? 'Pop-up alerts on' : 'Pop-up alerts off', message: 'Your bell still keeps every notification.' })
  }

  return (
    <Page width="form">
      <PageHeader eyebrow="Account" title="Settings" />

      <SectionCard title="Change password" description="You’ll stay signed in on this device." icon={KeyRound}>
        <form onSubmit={handleSubmit((v) => !mutation.isPending && mutation.mutate(v))} noValidate className="space-y-4">
          <PasswordField id="current_password" label="Current password" required autoComplete="current-password" error={errors.current_password?.message} {...register('current_password')} />
          <div>
            <PasswordField id="new_password" label="New password" required autoComplete="new-password" error={errors.new_password?.message} {...register('new_password')} />
            <PasswordStrength password={watch('new_password')} className="mt-3" />
          </div>
          <PasswordField id="confirm_password" label="Confirm new password" required autoComplete="new-password" error={errors.confirm_password?.message} {...register('confirm_password')} />
          <LoadingButton type="submit" icon={Save} loading={mutation.isPending} loadingText="Saving…" className="w-full sm:w-auto">
            Save new password
          </LoadingButton>
        </form>
      </SectionCard>

      {user.role === 'REGISTRAR' && <OfficeSettings />}

      <SectionCard title="Notifications" icon={Bell}>
        <Switch
          checked={liveToasts}
          onChange={savePref}
          label="Pop-up alerts on this device"
          description="Show a short pop-up when a request changes status. (Saved on this device only.)"
        />
      </SectionCard>
    </Page>
  )
}
