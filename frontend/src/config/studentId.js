/**
 * Student ID rules on the frontend — the ONE place to change them.
 * Keep in sync with backend/apps/accounts/student_id.py.
 *
 * We don't know what each part of the school's ID means yet, so the pattern is
 * loose and we never read program/year/campus out of it. The login page does
 * NOT validate the format (unknown values just get the generic error).
 */
export const STUDENT_ID_PATTERN = /^\d{3}[A-Za-z]-\d{4,6}$/
export const STUDENT_ID_EXAMPLE = '023A-10624'

/**
 * Cleans what the user typed in the "Student ID or email" field:
 * emails → trimmed + lowercase, Student IDs → trimmed + UPPERCASE.
 */
export function normalizeIdentifier(value) {
  const trimmed = (value ?? '').trim()
  return trimmed.includes('@') ? trimmed.toLowerCase() : trimmed.toUpperCase()
}
