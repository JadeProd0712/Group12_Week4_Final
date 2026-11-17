/**
 * Turns any API error into a short, friendly sentence. Never shows raw server errors.
 *   describeError(error, 'Couldn’t save your request.')
 */
export function describeError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error?.response) return describeNoResponse(error)
  const { status, data } = error.response
  if (status === 429) return data?.detail ?? 'Too many attempts. Please wait a moment and try again.'
  if (status === 403) return 'You don’t have permission to do this.'
  if (status >= 500) return 'Something went wrong on our side. Please try again in a moment.'
  if (typeof data?.detail === 'string') return data.detail
  const first = firstFieldError(data)
  return first ?? fallback
}

/** Finds the first message in a DRF error body like { field: ["msg"] } or nested { details: { x: [...] } }. */
export function firstFieldError(data) {
  if (!data || typeof data !== 'object') return null
  for (const value of Object.values(data)) {
    if (typeof value === 'string') return value
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
    if (value && typeof value === 'object') {
      const nested = firstFieldError(value)
      if (nested) return nested
    }
  }
  return null
}

/**
 * Copies DRF field errors into React Hook Form so they show under each field.
 * Returns true if at least one field error was applied.
 */
export function applyFieldErrors(error, setError, fields) {
  const data = error?.response?.data
  if (!data || typeof data !== 'object') return false
  let applied = false
  for (const name of fields) {
    const value = data[name]
    const message = Array.isArray(value) ? value[0] : typeof value === 'string' ? value : null
    if (message) {
      setError(name, { type: 'server', message }, { shouldFocus: !applied })
      applied = true
    }
  }
  return applied
}

/**
 * No response from the server. Say the REAL reason instead of always blaming the internet:
 *  - the device is offline            → "You're offline"
 *  - the request took too long        → timeout
 *  - the server didn't answer at all  → backend not running / unreachable (common on localhost)
 *  - not a network error at all       → a bug in the app (logged to the console)
 */
export function describeNoResponse(error) {
  if (error?.code === 'ERR_WARMING_UP') return 'The server is still starting. Please try again in a moment.'

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You’re offline. Check your internet connection and try again.'
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return 'The server took too long to answer. Please try again.'
  if (error?.code === 'ERR_NETWORK' || error?.isAxiosError) return 'Can’t reach the ClearTrack server. Make sure it’s running, then try again.'
  console.error(error) // a real bug: keep the details for the developer
  return 'Something went wrong in the app. Please try again.'
}
