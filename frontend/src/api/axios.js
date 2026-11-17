import axios from 'axios'

/**
 * One shared Axios instance for the whole app.
 *
 * Security rules:
 * - The ACCESS token lives only in this module's memory (never localStorage or
 *   sessionStorage). A page refresh loses it, and we get a new one from the
 *   httpOnly refresh cookie.
 * - `withCredentials: true` lets the browser send that cookie to Django.
 * - If a request fails with 401, we try ONE refresh and retry the request once.
 *   No loops.
 */
const baseURL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api'

let accessToken = null
export const setAccessToken = (token) => {
  accessToken = token
}

// AuthContext registers what to do when the session can't be refreshed.
let onSessionExpired = () => {}
export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler
}

const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

/**
 * Gets a new access token using the refresh cookie. If several requests need a
 * refresh at the same moment, they all share ONE request (the refresh token
 * rotates, so two parallel refreshes would log the user out).
 */
let refreshPromise = null
export function refreshAccessToken() {
  if (!refreshPromise) {
    const post = (config) => axios.request(config)
    const first = { method: 'post', url: `${baseURL}/auth/refresh/`, withCredentials: true, timeout: 15000 }
    const attempt = (config) =>
      post(config)
        .then((res) => (isWarmupResponse(res) ? retryWhileWaking(config, attempt) : res))
        .catch((err) => (isWarmupResponse(err.response) && !err.isWarmupTimeout ? retryWhileWaking(config, attempt) : Promise.reject(err)))
    refreshPromise = attempt(first)
      .then((res) => {
        if (first._wakeTries) signal('cleartrack:wake-end')
        accessToken = res.data.access
        return accessToken
      })
      .catch((error) => {
        accessToken = null
        throw error
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

const AUTH_ENDPOINTS = ['/auth/login/', '/auth/refresh/', '/auth/logout/']

/*
 * COLD START (Render free plan): after ~15 min without visitors the backend sleeps. The first
 * request then gets Render's HTML "service waking up" page, or a 502/504 from the gateway, instead
 * of our JSON. Such a request never reached Django, so sending it again is safe (also for POSTs
 * like Activate / Forgot password / Login). We retry quietly and tell the app to show
 * "Waking up the server…" (see components/common/WakeNotice.jsx).
 */
const WAKE_DELAYS = [2000, 4000, 6000, 8000, 10000, 12000] // ≈ 40 s in total
const WAKE_TIMEOUT = 15000

export function isWarmupResponse(response) {
  if (!response) return false
  if (response.status === 502 || response.status === 504) return true
  const type = String(response.headers?.['content-type'] ?? '')
  return type.includes('text/html') // our API never answers with HTML; Render's warm-up page does
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const signal = (name) => window.dispatchEvent(new Event(name))

async function retryWhileWaking(config, sender) {
  config._wakeTries = (config._wakeTries ?? 0) + 1
  if (config._wakeTries > WAKE_DELAYS.length) {
    signal('cleartrack:wake-end')
    const error = new Error('The server is still starting.')
    error.code = 'ERR_WARMING_UP'
    error.isWarmupTimeout = true
    error.config = config
    throw error
  }
  signal('cleartrack:wake-start')
  await sleep(WAKE_DELAYS[config._wakeTries - 1])
  return sender({ ...config, timeout: WAKE_TIMEOUT })
}

api.interceptors.response.use(
  (response) => {
    if (isWarmupResponse(response)) return retryWhileWaking(response.config, api)
    if (response.config?._wakeTries) signal('cleartrack:wake-end')
    return response
  },
  async (error) => {
    const request = error.config
    // warm-up page / gateway error / no answer at all while the server boots → try again
    const coldStart = isWarmupResponse(error.response) || (error.code === 'ERR_NETWORK' && request?._wakeTries)
    if (request && coldStart && !error.isWarmupTimeout) return retryWhileWaking(request, api)
    if (request?._wakeTries) signal('cleartrack:wake-end')

    const isAuthEndpoint = AUTH_ENDPOINTS.some((path) => request?.url?.includes(path))
    if (error.response?.status === 401 && request && !request._retried && !isAuthEndpoint) {
      request._retried = true // only one retry per request
      try {
        await refreshAccessToken()
        return api(request)
      } catch {
        onSessionExpired()
      }
    }
    return Promise.reject(error)
  },
)

/** Silently start waking the backend (Welcome, Login, Activate… call this when they open). */
let warmed = false
export function prewarmBackend() {
  if (warmed) return
  warmed = true
  axios.get(`${baseURL}/health/`, { timeout: 60000 }).catch(() => {})
}

export default api
