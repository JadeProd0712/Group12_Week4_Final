import { Loader2 } from 'lucide-react'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * A button with a built-in "working" state (UX standard §2).
 * While `loading` is true it is disabled, shows a spinner and the `loadingText`
 * (e.g. "Saving…"), so a slow request can't be sent twice by repeated taps.
 *
 *   <LoadingButton loading={mutation.isPending} loadingText="Submitting…" icon={Send}>Submit</LoadingButton>
 */
export default function LoadingButton({
  loading = false,
  loadingText,
  icon: Icon,
  variant = 'gold',
  className,
  children,
  disabled,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(btn[variant], loading && 'cursor-wait', className)}
      {...props}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        Icon && <Icon className="size-4" aria-hidden />
      )}
      <span>{loading ? (loadingText ?? children) : children}</span>
    </button>
  )
}
