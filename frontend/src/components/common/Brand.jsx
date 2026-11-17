import { useState } from 'react'
import { GraduationCap } from 'lucide-react'
import { site } from '@/config/site'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * ClearTrack logo: graduation cap inside a gold-ringed circle.
 * `tone="light"` for navy backgrounds (white text), default for white backgrounds.
 * To use the real school seal later, swap the <span> for <img src="/images/seal.png" alt="" />.
 */
export function LogoMark({ className, tone = 'dark' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full ring-2 ring-gold',
        tone === 'light' ? 'bg-white/10 ring-offset-0' : 'bg-navy ring-offset-2 ring-offset-white',
        className,
      )}
    >
      <GraduationCap className={cn('size-1/2', tone === 'light' ? 'text-white' : 'text-gold')} strokeWidth={2} />
    </span>
  )
}

export function Logo({ tone = 'dark', subtitle = true, className, markClassName }) {
  return (
    <span className={cn('flex items-center gap-3', className)}>
      <LogoMark tone={tone} className={markClassName} />
      <span className="leading-tight">
        <span className={cn('block text-[17px] font-extrabold tracking-tight', tone === 'light' ? 'text-white' : 'text-navy')}>
          {site.name}
        </span>
        {subtitle && (
          <span className={cn('block text-xs font-medium', tone === 'light' ? 'text-white/80' : 'text-slate')}>{site.tagline}</span>
        )}
      </span>
    </span>
  )
}

/**
 * Round avatar: the profile photo if there is one, otherwise initials on a navy→ocean circle.
 * Fixes the old "box behind the letters" bug: the circle clips its content (overflow-hidden)
 * and the initials are plain text with no background of their own.
 * Pass `src={user.avatar_url}`. If the photo fails to load, initials are shown instead.
 */
export function Avatar({ name, src, className }) {
  // remember WHICH url failed, so a new photo gets a fresh try
  const [failedSrc, setFailedSrc] = useState(null)
  const showPhoto = Boolean(src) && failedSrc !== src
  return (
    <span
      aria-hidden
      className={cn(
        'relative isolate grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-linear-to-br from-navy to-ocean text-sm font-bold text-white select-none',
        className,
      )}
    >
      {showPhoto ? (
        <img src={src} alt="" className="size-full object-cover" onError={() => setFailedSrc(src)} draggable={false} />
      ) : (
        <span className="leading-none">{initials(name)}</span>
      )}
    </span>
  )
}
