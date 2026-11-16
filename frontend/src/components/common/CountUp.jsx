import { useEffect, useRef, useState } from 'react'
import { animate, useInView, useReducedMotion } from 'motion/react'

/**
 * Counts from 0 up to `to` the first time it scrolls into view.
 * Shows the final number immediately if "reduce motion" is on.
 * Screen readers hear only the final value.
 */
export default function CountUp({ to, duration = 1 }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  const reduceMotion = useReducedMotion()
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!inView || reduceMotion) return
    const controls = animate(0, to, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setValue(Math.round(v)),
    })
    return () => controls.stop()
  }, [inView, reduceMotion, to, duration])

  return (
    <>
      <span ref={ref} aria-hidden>
        {reduceMotion ? to : value}
      </span>
      <span className="sr-only">{to}</span>
    </>
  )
}
