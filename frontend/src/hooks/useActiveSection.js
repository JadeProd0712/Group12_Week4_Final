import { useEffect, useState } from 'react'

/**
 * Scroll-spy: returns the id of the nav section under a line drawn at 35% of
 * the screen height, or null when that line is over a section that isn't in
 * the nav (hero, Problem/Solution, final CTA). At the very bottom of the page
 * the last id (Contact/footer) becomes active.
 */
export function useActiveSection(ids, lineRatio = 0.35) {
  const [active, setActive] = useState(null)
  const key = ids.join(',')

  useEffect(() => {
    const list = key.split(',')
    let frame = 0

    const update = () => {
      frame = 0
      const line = window.innerHeight * lineRatio
      let current = null
      for (const id of list) {
        const rect = document.getElementById(id)?.getBoundingClientRect()
        if (rect && rect.top <= line && rect.bottom > line) {
          current = id
          break
        }
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      if (atBottom) current = list[list.length - 1]
      setActive(current)
    }

    // run at most once per animation frame while scrolling
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [key, lineRatio])

  return active
}
