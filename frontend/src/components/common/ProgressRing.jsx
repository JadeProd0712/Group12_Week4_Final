import { motion, useReducedMotion } from 'motion/react'

/**
 * Circular progress ring, e.g. "5 of 7 offices approved".
 * The ring fills from 0 the first time it scrolls into view.
 */
export default function ProgressRing({ value, total, caption, size = 150, stroke = 12 }) {
  const reduceMotion = useReducedMotion()
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const percent = total > 0 ? Math.min(value / total, 1) : 0
  const finalOffset = circumference * (1 - percent)

  return (
    <div
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${value} of ${total} ${caption ?? ''}`.trim()}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        {/* track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
        />
        {/* progress */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-ocean)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: reduceMotion ? finalOffset : circumference }}
          whileInView={{ strokeDashoffset: finalOffset }}
          viewport={{ once: true }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        />
      </svg>

      <div className="absolute text-center" aria-hidden>
        <div className="font-bold leading-none text-navy" style={{ fontSize: size * 0.2 }}>
          {value}
          <span className="font-semibold text-slate" style={{ fontSize: size * 0.11 }}>
            {' '}
            of {total}
          </span>
        </div>
        {caption && (
          <div className="mt-1 font-medium text-slate" style={{ fontSize: Math.max(11, size * 0.08) }}>
            {caption}
          </div>
        )}
      </div>
    </div>
  )
}
