import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchMe, loginRequest, logoutRequest } from '@/api/auth'
import { refreshAccessToken, setAccessToken, setSessionExpiredHandler } from '@/api/axios'
import { AuthContext } from './auth-context'

/**
 * Keeps track of who is logged in.
 *
 * status:
 *   'loading'          — checking for an existing session (page just opened)
 *   'authenticated'    — `user` is set
 *   'unauthenticated'  — nobody logged in
 *
 * On page load it restores the session: refresh cookie → new access token → /me.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const restoreStarted = useRef(false)

  // If a token refresh fails later (e.g. session expired), sign out locally.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null)
      setUser(null)
      setStatus('unauthenticated')
    })
  }, [])

  // Session restore — runs once (the ref guards against React StrictMode's double run).
  useEffect(() => {
    if (restoreStarted.current) return
    restoreStarted.current = true
    ;(async () => {
      try {
        await refreshAccessToken()
        setUser(await fetchMe())
        setStatus('authenticated')
      } catch {
        setUser(null)
        setStatus('unauthenticated')
      }
    })()
  }, [])

  const login = useCallback(async (identifier, password) => {
    const loggedInUser = await loginRequest(identifier, password)
    setUser(loggedInUser)
    setStatus('authenticated')
    return loggedInUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } finally {
      setUser(null)
      setStatus('unauthenticated')
    }
  }, [])

  // After a change to the account (e.g. a new profile picture), the server returns the
  // fresh user; this puts it everywhere (top bar, sidebar, profile) at once.
  const updateUser = useCallback((nextUser) => setUser(nextUser), [])

  const value = useMemo(() => ({ user, status, login, logout, updateUser }), [user, status, login, logout, updateUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
