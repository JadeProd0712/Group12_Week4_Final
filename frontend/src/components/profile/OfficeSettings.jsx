import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Save } from 'lucide-react'
import api from '@/api/axios'
import { TextArea, TextField } from '@/components/common/FormField'
import LoadingButton from '@/components/common/LoadingButton'
import { SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { ErrorState } from '@/components/common/States'
import { useToast } from '@/hooks/useToast'
import { applyFieldErrors, describeError } from '@/lib/errors'

/**
 * Registrar → Settings → Office details. What students see on Help, login, welcome and
 * "ready for claim" screens. Saved on the server (one record), changes show for everyone.
 */
const FIELDS = [
  { key: 'office_name', label: 'Office name', max: 120 },
  { key: 'phone', label: 'Telephone', max: 60, inputMode: 'tel' },
  { key: 'email', label: 'Email', max: 254, type: 'email' },
  { key: 'address', label: 'Address', max: 200 },
  { key: 'hours', label: 'Office hours', max: 120, hint: 'e.g. Monday to Friday, 8:00 AM – 5:00 PM' },
]

export default function OfficeSettings() {
  const query = useQuery({ queryKey: ['site-settings'], queryFn: () => api.get('/registrar/site-settings/').then((r) => r.data) })
  if (query.isPending) {
    return (
      <SectionCard title="Office details" icon={Building2}>
        <div className="space-y-4">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      </SectionCard>
    )
  }
  if (query.isError) return <ErrorState title="Couldn’t load the office details" onRetry={() => query.refetch()} />
  return <OfficeForm key={query.data.updated_at} initial={query.data} />
}

function OfficeForm({ initial }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const dirty = [...FIELDS.map((f) => f.key), 'default_claim_instructions'].some((k) => form[k] !== initial[k])

  const save = useMutation({
    mutationFn: (body) => api.patch('/registrar/site-settings/', body).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.setQueryData(['site-settings'], data)
      queryClient.invalidateQueries({ queryKey: ['site'] }) // students' screens pick it up
      setErrors({})
      toast.success({ key: 'office', title: 'Office details saved', message: 'Students see the new details right away.' })
    },
    onError: (error) => {
      const found = {}
      applyFieldErrors(error, (name, { message }) => (found[name] = message), [...FIELDS.map((f) => f.key), 'default_claim_instructions'])
      setErrors(found)
      toast.error({ key: 'office', title: 'Couldn’t save', message: describeError(error) })
    },
  })

  const submit = (e) => {
    e.preventDefault()
    if (save.isPending) return
    const empty = {}
    for (const f of [...FIELDS, { key: 'default_claim_instructions' }]) if (!String(form[f.key] ?? '').trim()) empty[f.key] = 'This can’t be empty.'
    setErrors(empty)
    if (Object.keys(empty).length) return
    const body = {}
    for (const f of [...FIELDS, { key: 'default_claim_instructions' }]) body[f.key] = form[f.key]
    save.mutate(body)
  }

  return (
    <SectionCard title="Office details" description="Shown to students on Help, login and claim screens." icon={Building2}>
      <form noValidate onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <TextField
              key={f.key}
              id={`office-${f.key}`}
              className={f.key === 'address' || f.key === 'hours' ? 'sm:col-span-2' : undefined}
              label={f.label}
              required
              type={f.type}
              inputMode={f.inputMode}
              maxLength={f.max}
              hint={f.hint}
              value={form[f.key] ?? ''}
              error={errors[f.key]}
              onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
            />
          ))}
        </div>
        <TextArea
          id="office-claim"
          label="Default claim instructions"
          required
          rows={3}
          maxLength={1000}
          hint="Shown when a request is ready for claim (a document type can add its own)."
          value={form.default_claim_instructions ?? ''}
          error={errors.default_claim_instructions}
          onChange={(e) => setForm((s) => ({ ...s, default_claim_instructions: e.target.value }))}
        />
        <LoadingButton type="submit" icon={Save} loading={save.isPending} loadingText="Saving…" disabled={!dirty} className="w-full sm:w-auto">
          Save office details
        </LoadingButton>
      </form>
    </SectionCard>
  )
}
