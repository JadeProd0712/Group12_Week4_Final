import { GraduationCap } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Placeholder school seal (navy circle, gold ring, graduation cap).
 * Replace with the real seal image later, e.g. <img src="/seal.png" />.
 */
export default function Seal({ className }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-navy ring-2 ring-gold ring-offset-2 ring-offset-white',
        className,
      )}
    >
      <GraduationCap className="size-1/2 text-gold" strokeWidth={2} />
    </span>
  )
}
