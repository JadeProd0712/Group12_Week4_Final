import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { LogIn } from 'lucide-react'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/**
 * Mobile-only bar pinned to the bottom with one full-width "Log in" button.
 * It appears only after the hero buttons scroll out of view, and hides again
 * when the final call-to-action buttons are on screen (no duplicate buttons).
 */
export default function MobileStickyBar() {
  const [pastHero, setPastHero] = useState(false)
  const [ctaVisible, setCtaVisible] = useState(false)

  useEffect(() => {
    const hero = document.getElementById('hero-actions')
    const cta = document.getElementById('cta-actions')

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.target === hero) {
          // past = not visible AND above the viewport
          setPastHero(!entry.isIntersecting && entry.boundingClientRect.top < 0)
        }
        if (entry.target === cta) setCtaVisible(entry.isIntersecting)
      })
    })

    if (hero) observer.observe(hero)
    if (cta) observer.observe(cta)
    return () => observer.disconnect()
  }, [])

  return (
    <AnimatePresence>
      {pastHero && !ctaVisible && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'tween', duration: 0.2 }}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(15_27_45/0.06)] md:hidden"
        >
          <Link to="/login" className={cn(btn.gold, 'w-full')}>
            <LogIn className="size-4" aria-hidden /> Log in
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
