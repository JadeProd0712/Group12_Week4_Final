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
    refreshPromise = axios
      .post(`${baseURL}/auth/refresh/`, null, { withCredentials: true, timeout: 15000 })
      .then((res) => {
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

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config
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

export default api
