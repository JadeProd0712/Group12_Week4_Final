import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Live password rules + a 4-step strength meter (used on Set password and Settings). */
export const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'A letter and a number', test: (p) => /[a-z]/i.test(p) && /\d/.test(p) },
  { label: 'An uppercase letter or a symbol', test: (p) => /[A-Z]/.test(p) || /[^a-z0-9]/i.test(p) },
  { label: 'Not only numbers', test: (p) => p.length > 0 && !/^\d+$/.test(p) },
]

const LEVELS = [
  { label: 'Too weak', bar: 'bg-rejected', text: 'text-red-700' },
  { label: 'Weak', bar: 'bg-orange-500', text: 'text-orange-800' },
  { label: 'Fair', bar: 'bg-pending', text: 'text-amber-800' },
  { label: 'Good', bar: 'bg-ocean', text: 'text-ocean' },
  { label: 'Strong', bar: 'bg-approved', text: 'text-green-700' },
]

export default function PasswordStrength({ password = '', className }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(password)).length
  const level = password ? LEVELS[passed] : null
  return (
    <div className={className}>
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cn('h-1.5 rounded-full transition-colors duration-200', level && i < passed ? level.bar : 'bg-line')} />
          ))}
        </div>
        <span className={cn('w-16 text-right text-xs font-bold', level?.text ?? 'text-slate')} aria-live="polite">
          {level?.label ?? ''}
        </span>
      </div>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(password)
          return (
            <li key={rule.label} className={cn('flex items-center gap-1.5 text-sm', ok ? 'text-green-700' : 'text-slate')}>
              {ok ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
              {rule.label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
