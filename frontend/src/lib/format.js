/** Small display helpers used everywhere. */

const dateFmt = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('en-PH', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
})
const longDateFmt = new Intl.DateTimeFormat('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })

const toDate = (value) => (value instanceof Date ? value : new Date(value))

/** "Nov 16, 2026" */
export const formatDate = (value) => (value ? dateFmt.format(toDate(value)) : '—')
/** "Nov 16, 2026, 3:05 PM" */
export const formatDateTime = (value) => (value ? dateTimeFmt.format(toDate(value)) : '—')
/** "Monday, November 16, 2026" — for claim dates. Date-only strings are read as local dates. */
export const formatLongDate = (value) => {
  if (!value) return '—'
  const date = typeof value === 'string' && value.length === 10 ? new Date(`${value}T00:00:00`) : toDate(value)
  return longDateFmt.format(date)
}
export const formatMoney = (value) => (value === null || value === undefined || value === '' ? '—' : money.format(Number(value)))

/** "just now", "5 min ago", "3 h ago", "Yesterday", then the date. */
export function timeAgo(value) {
  if (!value) return ''
  const seconds = Math.round((Date.now() - toDate(value).getTime()) / 1000)
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return formatDate(value)
}

/** Badge text: 0 → '', 5 → '5', 12 → '9+' */
export const badgeCount = (n) => (!n ? '' : n > 9 ? '9+' : String(n))

/** "Juan Dela Cruz" → "JD" */
export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

/** "1 request" / "3 requests" */
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

/** Today as YYYY-MM-DD in the user's timezone (for <input type="date" min>). */
export function todayISO() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Copy types of one requested document as short text.
 *   [{option:'Original', copies:1}]                       → 'Original'
 *   [{option:'Original', copies:2}]                       → 'Original · 2 copies'
 *   [{option:'Original', copies:1}, {option:'CTC', copies:2}] → 'Original ×1 + CTC ×2'
 *   [] (document without copy types), copies 3              → '3 copies'
 */
export function copySummary(lines = [], copies = 1) {
  if (!lines.length) return copies > 1 ? `${copies} copies` : ''
  if (lines.length === 1) return [lines[0].option, lines[0].copies > 1 ? `${lines[0].copies} copies` : null].filter(Boolean).join(' · ')
  return lines.map((l) => `${l.option} ×${l.copies}`).join(' + ')
}
