import { motion, useScroll, useSpring } from 'motion/react'

/** Thin 3px gold bar at the very top that fills as you scroll down the page. */
export default function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 40, restDelta: 0.001 })

  return (
    <motion.div
      aria-hidden
      className="fixed inset-x-0 top-0 z-[55] h-[3px] origin-left bg-gold"
      style={{ scaleX }}
    />
  )
}
