/**
 * Shared animation settings so every section moves the same way.
 * Only transform + opacity are animated (smooth, no layout shift).
 */
export const ease = [0.22, 1, 0.36, 1]

/** Fade in while sliding up 16px */
export const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease } },
}

/** Parent that reveals its children one after another (80ms apart by default) */
export const stagger = (step = 0.08, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren: delay } },
})

/** Viewport settings for scroll reveals: trigger once, when 20% is visible */
export const inViewOnce = { once: true, amount: 0.2 }
