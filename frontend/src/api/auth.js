import api, { setAccessToken } from './axios'
import { describeNoResponse } from '@/lib/errors'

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

/** Activation: always resolves with the same generic message (never reveals if the ID exists). */
export const requestActivation = (studentId) => api.post('/auth/activation/', { student_id: studentId }).then((r) => r.data)
export const requestPasswordReset = (identifier) => api.post('/auth/password/forgot/', { identifier }).then((r) => r.data)
export const checkLinkToken = (token) => api.get('/auth/password/check/', { params: { token } }).then((r) => r.data)
export const setPasswordWithToken = (payload) => api.post('/auth/password/set/', payload).then((r) => r.data)

export async function changePassword(payload) {
  const { data } = await api.post('/auth/password/change/', payload)
  setAccessToken(data.access) // this device stays signed in; other devices are signed out
  return data
}

/** Profile picture: upload (a Blob/File) or remove. Both return the updated user. */
export async function uploadAvatar(blob, filename = 'avatar.jpg') {
  const form = new FormData()
  form.append('avatar', blob, filename)
  // The shared instance defaults to JSON; multipart lets the browser add the file boundary.
  const { data } = await api.post('/auth/me/avatar/', form, { timeout: 30000, headers: { 'Content-Type': 'multipart/form-data' } })
  return data
}
export const deleteAvatar = () => api.delete('/auth/me/avatar/').then((r) => r.data)

/** Profile editing (both roles). Each returns the updated user. */
export const updateMyName = (body) => api.patch('/auth/me/', body).then((r) => r.data)
/** Registrar: change email now (keeps this device signed in, other devices are signed out). */
export async function changeMyEmailNow(body) {
  const { data } = await api.patch('/auth/me/email/', body)
  setAccessToken(data.access)
  return data
}
/** Student: send a confirmation link to the new address; cancel a pending change. */
export const requestEmailChange = (body) => api.post('/auth/me/email/request/', body).then((r) => r.data)
export const cancelEmailChange = () => api.delete('/auth/me/email/request/').then((r) => r.data)
export const confirmEmailChange = (token) => api.post('/auth/me/email/confirm/', { token }).then((r) => r.data)

/** Student: replace the registrar's temporary password (returns the user + a fresh access token). */
export async function changeRequiredPassword(body) {
  const { data } = await api.post('/auth/change-password-required/', body)
  setAccessToken(data.access)
  return data
}

/** Turns any login error into a safe, friendly message (never reveals if an account exists). */
export function describeLoginError(error) {
  if (!error?.response) return describeNoResponse(error)
  const { status, data } = error.response
  if (status === 401) return data?.detail ?? 'Incorrect ID/email or password.'
  if (status === 429) return data?.detail ?? 'Too many login attempts. Please wait a moment and try again.'
  return 'Something went wrong on our side. Please try again in a moment.'
}
