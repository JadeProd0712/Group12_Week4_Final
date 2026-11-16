import { BadgeCheck, CheckCircle2, Circle, Clock, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Status pill. Always shows an icon AND text, so it works for color-blind users.
 * Light tint of the status color + darker text for readable contrast.
 */
const STATUS = {
  APPROVED: { label: 'Approved', icon: CheckCircle2, className: 'bg-approved/12 text-green-700' },
  PENDING: { label: 'Pending', icon: Clock, className: 'bg-pending/15 text-amber-700' },
  REJECTED: { label: 'Rejected', icon: XCircle, className: 'bg-rejected/12 text-red-700' },
  COMPLETED: { label: 'Completed', icon: BadgeCheck, className: 'bg-completed/12 text-blue-700' },
  WAITING: { label: 'Waiting', icon: Circle, className: 'bg-muted text-slate' },
}

export default function StatusBadge({ status, label, className }) {
  const config = STATUS[status] ?? STATUS.WAITING
  const Icon = config.icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        config.className,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label ?? config.label}
    </span>
  )
}
