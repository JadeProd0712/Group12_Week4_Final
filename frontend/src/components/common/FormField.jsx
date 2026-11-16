import { useState } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Form inputs with a visible label and an error message UNDER the field
 * (rules: docs/UX_STANDARDS.md §4). Works with React Hook Form:
 *   <TextField id="email" label="Email" error={errors.email?.message} {...register('email')} />
 */
const inputClass =
  'mt-2 block h-12 w-full rounded-xl border bg-white px-4 text-base text-ink placeholder:text-slate/70 ' +
  'transition-[border-color,box-shadow] duration-150 focus:outline-none focus-visible:outline-none focus:ring-4'

const okClass = 'border-input focus:border-ocean focus:ring-ocean/15'
const errorClass = 'border-rejected focus:border-rejected focus:ring-rejected/15'

function FieldError({ id, message }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 text-sm text-red-700">
      <AlertCircle className="size-4 shrink-0" aria-hidden />
      {message}
    </p>
  )
}

function FieldLabel({ id, label, action }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {action}
    </div>
  )
}

export function TextField({ id, label, error, labelAction, className, ...inputProps }) {
  const errorId = `${id}-error`
  return (
    <div className={className}>
      <FieldLabel id={id} label={label} action={labelAction} />
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(inputClass, error ? errorClass : okClass)}
        {...inputProps}
      />
      <FieldError id={errorId} message={error} />
    </div>
  )
}

/** Password input with an accessible show/hide button. */
export function PasswordField({ id, label, error, labelAction, className, ...inputProps }) {
  const [visible, setVisible] = useState(false)
  const errorId = `${id}-error`
  return (
    <div className={className}>
      <FieldLabel id={id} label={label} action={labelAction} />
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(inputClass, 'pr-12', error ? errorClass : okClass)}
          {...inputProps}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute top-1/2 right-1 mt-1 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate hover:bg-surface hover:text-navy"
        >
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  )
}
