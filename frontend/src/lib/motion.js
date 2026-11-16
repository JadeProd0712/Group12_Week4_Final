/**
 * Shared animation settings so every screen moves the same way.
 * Only transform + opacity are animated (smooth, no layout shift), 150–250ms.
 * The app is wrapped in <MotionConfig reducedMotion="user">.
 */
export const ease = [0.22, 1, 0.36, 1]
export const DURATION = { fast: 0.15, base: 0.2, slow: 0.25 }

/** Fade in while sliding up a little */
export const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease } },
}

/** Parent that reveals its children one after another */
export const stagger = (step = 0.05, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren: delay } },
})

/** Page change: short fade with a tiny slide */
export const page = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease } },
  exit: { opacity: 0, transition: { duration: DURATION.fast } },
}

/** Tap feedback for buttons and cards */
export const tap = { scale: 0.97 }

/** Viewport settings for scroll reveals: trigger once, when 20% is visible */
export const inViewOnce = { once: true, amount: 0.2 }
