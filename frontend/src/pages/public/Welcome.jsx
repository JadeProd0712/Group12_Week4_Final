import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { GraduationCap } from 'lucide-react'
import WelcomeScreen from '@/components/welcome/WelcomeScreen'
import { landingFor } from '@/config/roles'
import { site } from '@/config/site'
import { prewarmBackend } from '@/api/axios'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'

/*
 * "/" = Launch screen (≈1.5 s, once per browser session) → Welcome screen.
 * Already logged in → straight to /student or /registrar (both screens skipped).
 * Reduced motion → no launch animation.
 */

const LAUNCH_KEY = 'cleartrack:launch-seen'
const LAUNCH_MS = 1500

// sessionStorage can throw (private mode, blocked storage), so always guard it
function launchSeen() {
  try {
    return sessionStorage.getItem(LAUNCH_KEY) === '1'
  } catch {
    return true
  }
}
function markLaunchSeen() {
  try {
    sessionStorage.setItem(LAUNCH_KEY, '1')
  } catch {
    /* the launch screen may show again next time; harmless */
  }
}

export default function Welcome() {
  const { status, user } = useAuth()
  const reduceMotion = useReducedMotion()
  const [launching, setLaunching] = useState(() => !reduceMotion && !launchSeen())

  usePageTitle() // tab shows just "ClearTrack"
  useEffect(() => prewarmBackend(), []) // wake the API while the visitor reads/types

  useEffect(() => {
    if (!launching) return
    const timer = setTimeout(() => {
      markLaunchSeen()
      setLaunching(false)
    }, LAUNCH_MS)
    return () => clearTimeout(timer)
  }, [launching])

  if (status === 'authenticated' && user) return <Navigate to={landingFor(user)} replace />

  // While the session check runs, the launch screen doubles as the loading screen.
  const showLaunch = launching || status === 'loading'

  return (
    <AnimatePresence mode="wait" initial={false}>
      {showLaunch ? (
        <LaunchScreen key="launch" />
      ) : (
        <motion.div key="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
          <WelcomeScreen />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Navy screen with the ClearTrack mark fading and scaling in. Transform + opacity only. */
function LaunchScreen() {
  return (
    <motion.div
      role="status"
      aria-label={`${site.name} is loading`}
      className="fixed inset-0 z-50 grid place-items-center bg-navy"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="flex flex-col items-center">
        <motion.span
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="grid size-24 place-items-center rounded-full bg-white/10 ring-4 ring-gold"
          aria-hidden
        >
          <GraduationCap className="size-12 text-white" strokeWidth={1.8} />
        </motion.span>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.25 }}
          className="mt-5 text-3xl font-extrabold tracking-tight text-white"
        >
          {site.name}
        </motion.p>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.4 }} className="mt-1 text-sm font-medium text-white/80">
          {site.tagline}
        </motion.p>
      </div>
    </motion.div>
  )
}
