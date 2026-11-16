import api, { setAccessToken } from './axios'

/** POST /auth/login/ → saves the access token in memory and returns the user. */
export async function loginRequest(identifier, password) {
  const { data } = await api.post('/auth/login/', { identifier, password })
  setAccessToken(data.access)
  return data.user
}

/** GET /auth/me/ → the logged-in user. */
export async function fetchMe() {
  const { data } = await api.get('/auth/me/')
  return data
}

/** POST /auth/logout/ → server blacklists the refresh token and clears the cookie. */
export async function logoutRequest() {
  try {
    await api.post('/auth/logout/')
  } finally {
    setAccessToken(null)
  }
}

/** Turns any login error into a safe, friendly message (never reveals if an account exists). */
export function describeLoginError(error) {
  if (!error?.response) return 'Can’t reach the server. Check your connection and try again.'
  const { status, data } = error.response
  if (status === 401) return data?.detail ?? 'Incorrect ID/email or password.'
  if (status === 429) return data?.detail ?? 'Too many login attempts. Please wait a moment and try again.'
  return 'Something went wrong on our side. Please try again in a moment.'
}
