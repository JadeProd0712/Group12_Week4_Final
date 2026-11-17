/**
 * DEVELOPMENT ONLY. Warns in the browser console when the page is wider than the screen
 * (sideways scroll), and names the elements that stick out. Runs after each navigation
 * and resize. Open DevTools → Console while clicking through the menus at 360/768/1280px.
 *
 * Why: CLAUDE.md rule "no horizontal overflow on any route". (No Playwright in this project;
 * adding it would be a new package.)
 */
export function startOverflowCheck() {
  let timer = null
  const check = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const width = document.documentElement.clientWidth
      const culprits = [...document.querySelectorAll('body *')].filter((el) => {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || getComputedStyle(el).position === 'fixed') return false
        return r.right > width + 1 || r.left < -1
      })
      // keep only the outermost offenders (their children stick out because of them)
      const top = culprits.filter((el) => !culprits.some((other) => other !== el && other.contains(el)))
      const hidden = top.filter((el) => !el.parentElement?.closest('[data-allow-overflow], .overflow-x-auto, .overflow-hidden'))
      if (hidden.length) {
        console.warn(`[overflow] ${location.pathname}: ${hidden.length} element(s) wider than the ${width}px screen`, hidden)
      }
    }, 600)
  }
  window.addEventListener('resize', check)
  const observer = new MutationObserver(check)
  observer.observe(document.body, { childList: true, subtree: true })
  check()
}
