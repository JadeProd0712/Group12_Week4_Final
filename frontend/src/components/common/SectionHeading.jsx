import { cn } from '@/lib/utils'
import { Stagger, StaggerItem } from './Reveal'

/**
 * The rhythm every section uses: small uppercase label → headline (last words
 * in ocean blue) → one gray sentence. The three parts fade up one by one.
 */
export default function SectionHeading({ eyebrow, title, highlight, description, align = 'center', className }) {
  return (
    <Stagger className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl', className)}>
      {eyebrow && (
        <StaggerItem as="p" className="text-xs font-bold tracking-[0.2em] text-ocean uppercase">
          {eyebrow}
        </StaggerItem>
      )}
      <StaggerItem as="h2" className="mt-3 text-3xl font-extrabold tracking-[-0.01em] text-navy sm:text-4xl">
        {title} {highlight && <span className="text-ocean">{highlight}</span>}
      </StaggerItem>
      {description && (
        <StaggerItem as="p" className="mt-3 text-base text-slate sm:text-lg">
          {description}
        </StaggerItem>
      )}
    </Stagger>
  )
}
