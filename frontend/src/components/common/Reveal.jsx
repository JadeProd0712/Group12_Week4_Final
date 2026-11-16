import { motion, useReducedMotion } from 'motion/react'
import { fadeUp, inViewOnce, stagger } from '@/lib/motion'

/**
 * Scroll-reveal helpers. With "reduce motion" on, content is shown
 * immediately, fully visible and in place.
 *
 *   <Reveal>…</Reveal>                       one block fades up
 *   <Stagger><StaggerItem/>…</Stagger>       children fade up one by one
 */
export default function Reveal({ children, delay = 0, className, as = 'div' }) {
  const reduceMotion = useReducedMotion()
  const Component = motion[as]
  return (
    <Component
      className={className}
      initial={reduceMotion ? false : 'hidden'}
      whileInView="show"
      viewport={inViewOnce}
      variants={{
        hidden: fadeUp.hidden,
        show: { ...fadeUp.show, transition: { ...fadeUp.show.transition, delay } },
      }}
    >
      {children}
    </Component>
  )
}

export function Stagger({ children, className, step = 0.08, delay = 0, as = 'div' }) {
  const reduceMotion = useReducedMotion()
  const Component = motion[as]
  return (
    <Component
      className={className}
      initial={reduceMotion ? false : 'hidden'}
      whileInView="show"
      viewport={inViewOnce}
      variants={stagger(step, delay)}
    >
      {children}
    </Component>
  )
}

export function StaggerItem({ children, className, as = 'div' }) {
  const Component = motion[as]
  return (
    <Component className={className} variants={fadeUp}>
      {children}
    </Component>
  )
}
