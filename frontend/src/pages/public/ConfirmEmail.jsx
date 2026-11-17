import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { CheckCircle2, LinkIcon, Loader2, LogIn } from 'lucide-react'
import { confirmEmailChange } from '@/api/auth'
import AuthLayout from '@/components/auth/AuthLayout'
import { useAuth } from '@/hooks/useAuth'
import { describeError } from '@/lib/errors'
import { fadeUp } from '@/lib/motion'
import { btn } from '@/lib/styles'

/**
 * /confirm-email?token=…  — opened from the "Confirm your new email" message.
 * Confirms once, then removes the token from the address bar. Other sessions are signed out,
 * so the student logs in again with the new email (or their Student ID).
 */
export default function ConfirmEmail() {
  const [params] = useSearchParams()
  const [token] = useState(() => params.get('token') ?? '')
  const [state, setState] = useState(token ? 'working' : 'invalid') // working | done | invalid
  const [message, setMessage] = useState('')
  const { logout, status } = useAuth()
  const started = useRef(false)

  useEffect(() => {
    if (params.get('token')) window.history.replaceState(null, '', '/confirm-email')
  }, [params])

  useEffect(() => {
    if (!token || started.current) return
    started.current = true // React dev mode runs effects twice; the link must be used only once
    confirmEmailChange(token)
      .then((res) => {
        setMessage(res.detail)
        setState('done')
        if (status === 'authenticated') logout() // this session was ended on the server too
      })
      .catch((err) => {
        setMessage(describeError(err))
        setState('invalid')
      })
  }, [token, logout, status])

  return (
    <AuthLayout title="Confirm email" panelTitle="One step to update your email." panelText="Future links and notices will go to your new address.">
      <motion.div variants={fadeUp} className="text-center">
        {state === 'working' && (
          <>
            <Loader2 className="mx-auto size-10 animate-spin text-ocean" aria-hidden />
            <p className="mt-4 text-slate" role="status">
              Confirming your new email…
            </p>
          </>
        )}
        {state === 'done' && (
          <>
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-approved/12 text-green-700">
              <CheckCircle2 className="size-8" aria-hidden />
            </span>
            <h1 className="mt-5 text-3xl font-extrabold text-navy">Email updated</h1>
            <p className="mt-2 text-slate">{message}</p>
            <Link to="/login" className={`${btn.gold} mt-7 w-full`}>
              <LogIn className="size-4" aria-hidden /> Log in
            </Link>
          </>
        )}
        {state === 'invalid' && (
          <>
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-pending/15 text-amber-800">
              <LinkIcon className="size-8" aria-hidden />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold text-navy">This link can’t be used</h1>
            <p className="mt-2 text-slate">{message || 'The link is missing or incomplete.'} You can ask for a new one from your profile.</p>
            <Link to="/login" className={`${btn.outline} mt-7 w-full`}>
              Go to log in
            </Link>
          </>
        )}
      </motion.div>
    </AuthLayout>
  )
}
