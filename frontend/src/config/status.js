import { BadgeCheck, Ban, CheckCircle2, Clock, FileCheck, PackageCheck, RotateCcw, Search, XCircle } from 'lucide-react'

/**
 * Everything about a request status in ONE place: label, icon, colors and what
 * the student should do next. Keys match the Django Status choices exactly.
 * Status is ALWAYS shown as icon + text + color (never color alone).
 */
export const STATUS = {
  SUBMITTED: {
    label: 'Submitted', icon: FileCheck, tone: 'info',
    next: 'Get each signature on your checklist on paper, then bring the signed form to the Registrar’s Office.',
  },
  UNDER_REVIEW: {
    label: 'Under Review', icon: Search, tone: 'pending',
    next: 'The Registrar received your form and is checking each requirement. We’ll notify you of the decision.',
  },
  NEEDS_REVISION: {
    label: 'Needs Revision', icon: RotateCcw, tone: 'warning',
    next: 'Read the Registrar’s reason, fix what’s missing on your form, then tap Resubmit.',
  },
  APPROVED: {
    label: 'Approved', icon: CheckCircle2, tone: 'success',
    next: 'All requirements are verified. The Registrar is preparing your document. You’ll get a claim date soon.',
  },
  READY_FOR_CLAIM: {
    label: 'Ready for Claim', icon: PackageCheck, tone: 'success',
    next: 'Your document is ready. Bring a valid ID and your reference number to the Registrar’s Office.',
  },
  CLAIMED: {
    label: 'Claimed', icon: BadgeCheck, tone: 'done',
    next: 'You claimed your document. This request is now in your history.',
  },
  REJECTED: {
    label: 'Rejected', icon: XCircle, tone: 'danger',
    next: 'The Registrar rejected this request. Read the reason, or visit the Registrar’s Office for help.',
  },
  CANCELLED: {
    label: 'Cancelled', icon: Ban, tone: 'neutral',
    next: 'You cancelled this request.',
  },
}

/** Tailwind classes per tone. Darker text on a light tint keeps contrast ≥ 4.5:1. */
export const TONE = {
  info: { badge: 'bg-completed/12 text-blue-700', solid: 'bg-completed', soft: 'bg-completed/10 text-blue-700' },
  pending: { badge: 'bg-pending/15 text-amber-800', solid: 'bg-pending', soft: 'bg-pending/12 text-amber-800' },
  warning: { badge: 'bg-orange-100 text-orange-800', solid: 'bg-orange-500', soft: 'bg-orange-50 text-orange-800' },
  success: { badge: 'bg-approved/12 text-green-700', solid: 'bg-approved', soft: 'bg-approved/10 text-green-700' },
  done: { badge: 'bg-navy/8 text-navy', solid: 'bg-navy', soft: 'bg-navy/5 text-navy' },
  danger: { badge: 'bg-rejected/12 text-red-700', solid: 'bg-rejected', soft: 'bg-rejected/8 text-red-700' },
  neutral: { badge: 'bg-muted text-slate', solid: 'bg-slate', soft: 'bg-muted text-slate' },
}

export const statusMeta = (code) => STATUS[code] ?? { label: code, icon: Clock, tone: 'neutral', next: '' }

/** The happy path shown in the tracker. Needs Revision / Rejected / Cancelled are drawn as side states. */
export const TRACK = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'READY_FOR_CLAIM', 'CLAIMED']

export const ACTIVE_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_REVISION', 'APPROVED', 'READY_FOR_CLAIM']
export const FINAL_STATUSES = ['CLAIMED', 'REJECTED', 'CANCELLED']

export const REQUEST_TYPES = {
  GRADUATION_APPLICATION: { label: 'Application for Graduation', short: 'Graduation' },
  DOCUMENT_REQUEST: { label: 'Document Request', short: 'Documents' },
}

export const CATEGORIES = {
  GRADUATING: 'Graduating',
  TRANSFERRING: 'Transferring',
}

export const ACCOUNT_STATUS = {
  ACTIVE: { label: 'Active', icon: CheckCircle2, tone: 'success' },
  NOT_ACTIVATED: { label: 'Not activated', icon: Clock, tone: 'pending' },
  DISABLED: { label: 'Disabled', icon: Ban, tone: 'neutral' },
}
