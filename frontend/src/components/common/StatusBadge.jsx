import { ACCOUNT_STATUS, TONE, statusMeta } from '@/config/status'
import { cn } from '@/lib/utils'

/**
 * Status pill. Always shows an icon AND text, so it works for color-blind users.
 *   <StatusBadge status="UNDER_REVIEW" />        request status
 *   <StatusBadge account="NOT_ACTIVATED" />      student account status
 */
export default function StatusBadge({ status, account, label, size = 'md', className }) {
  const meta = account ? (ACCOUNT_STATUS[account] ?? ACCOUNT_STATUS.ACTIVE) : statusMeta(status)
  const Icon = meta.icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap',
        size === 'lg' ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-xs',
        TONE[meta.tone]?.badge,
        className,
      )}
    >
      <Icon className={size === 'lg' ? 'size-4' : 'size-3.5'} aria-hidden />
      {label ?? meta.label}
    </span>
  )
}
