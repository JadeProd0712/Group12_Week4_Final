import { forwardRef, useState } from 'react'
import { AlertCircle, Check, ChevronDown, Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Form inputs with a visible label ABOVE, helper text and an error message UNDER
 * the field (UX standard §4). Work with React Hook Form:
 *   <TextField id="email" label="Email" required hint="Your school email" error={errors.email?.message} {...register('email')} />
 */
const inputClass =
  'mt-2 block w-full rounded-xl border bg-white px-4 text-base text-ink placeholder:text-slate/70 ' +
  'transition-[border-color,box-shadow] duration-150 focus:outline-none focus-visible:outline-none focus:ring-4 ' +
  'disabled:bg-surface disabled:text-slate'

const okClass = 'border-input focus:border-ocean focus:ring-ocean/15'
const errorClass = 'border-rejected focus:border-rejected focus:ring-rejected/15'

export function FieldError({ id, message }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 text-sm text-red-700">
      <AlertCircle className="size-4 shrink-0" aria-hidden />
      {message}
    </p>
  )
}

export function FieldLabel({ id, label, action, required, optional }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-red-700" aria-hidden>
            *
          </span>
        )}
        {optional && <span className="ml-1.5 font-normal text-slate">(optional)</span>}
      </label>
      {action}
    </div>
  )
}

function describedBy(id, error, hint) {
  return [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined
}

function Hint({ id, hint, error }) {
  if (!hint || error) return null
  return (
    <p id={`${id}-hint`} className="mt-1.5 text-sm text-slate">
      {hint}
    </p>
  )
}

/** Optional icon at the start of a field (e.g. an ID card or a lock). Decorative only. */
function LeadingIcon({ icon: Icon, error }) {
  if (!Icon) return null
  return (
    <Icon
      aria-hidden
      className={cn('pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2', error ? 'text-red-700' : 'text-slate')}
    />
  )
}

export const TextField = forwardRef(function TextField(
  { id, label, error, hint, labelAction, required, optional, className, inputClassName, icon, ...inputProps },
  ref,
) {
  return (
    <div className={className}>
      <FieldLabel id={id} label={label} action={labelAction} required={required} optional={optional} />
      <div className="relative mt-2">
        <LeadingIcon icon={icon} error={error} />
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(inputClass, 'mt-0 h-12', icon && 'pl-12', error ? errorClass : okClass, inputClassName)}
          {...inputProps}
        />
      </div>
      <Hint id={id} hint={hint} error={error} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
})

export const TextArea = forwardRef(function TextArea(
  { id, label, error, hint, required, optional, className, rows = 3, ...props },
  ref,
) {
  return (
    <div className={className}>
      <FieldLabel id={id} label={label} required={required} optional={optional} />
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(inputClass, 'resize-y py-3 leading-relaxed', error ? errorClass : okClass)}
        {...props}
      />
      <Hint id={id} hint={hint} error={error} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
})

/** Native select (best on phones for short lists). options: [{ value, label }] */
export const SelectField = forwardRef(function SelectField(
  { id, label, error, hint, required, optional, options, placeholder, className, ...props },
  ref,
) {
  return (
    <div className={className}>
      <FieldLabel id={id} label={label} required={required} optional={optional} />
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(inputClass, 'h-12 appearance-none pr-11', error ? errorClass : okClass)}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-4 mt-1 size-5 -translate-y-1/2 text-slate" aria-hidden />
      </div>
      <Hint id={id} hint={hint} error={error} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
})

/** Checkbox row with a 48px tap area. */
export const CheckboxField = forwardRef(function CheckboxField({ id, label, description, className, ...props }, ref) {
  return (
    <label htmlFor={id} className={cn('flex min-h-12 cursor-pointer items-start gap-3 py-2', className)}>
      <span className="relative mt-0.5 grid size-6 shrink-0 place-items-center">
        <input ref={ref} id={id} type="checkbox" className="peer size-6 cursor-pointer appearance-none rounded-md border-2 border-input bg-white transition-colors checked:border-ocean checked:bg-ocean focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-2" {...props} />
        <Check className="pointer-events-none absolute size-4 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      <span>
        <span className="block font-medium text-ink">{label}</span>
        {description && <span className="block text-sm text-slate">{description}</span>}
      </span>
    </label>
  )
})

/**
 * THE password input (login, set password, change password). Use this everywhere, never a raw
 * <input type="password">.
 *  - The eye button sits INSIDE the field, vertically centered (the wrapper holds the top margin,
 *    so input and button share the same box), 40px target, right 4px.
 *  - pr-12 keeps typed text from running under the icon.
 *  - Edge/IE's own reveal eye is hidden in index.css, so only ours shows.
 *  - onMouseDown preventDefault: clicking the eye doesn't take focus away from the input.
 */
export const PasswordField = forwardRef(function PasswordField(
  { id, label, error, hint, labelAction, required, className, icon, ...inputProps },
  ref,
) {
  const [visible, setVisible] = useState(false)
  return (
    <div className={className}>
      <FieldLabel id={id} label={label} action={labelAction} required={required} />
      <div className="relative mt-2">
        <LeadingIcon icon={icon} error={error} />
        <input
          ref={ref}
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(inputClass, 'mt-0 h-12 pr-12', icon && 'pl-12', error ? errorClass : okClass)}
          {...inputProps}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-navy focus-visible:ring-2 focus-visible:ring-ocean focus-visible:outline-none active:scale-90 motion-reduce:transition-none"
        >
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      </div>
      <Hint id={id} hint={hint} error={error} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
})
