/**
 * Shared button looks (button hierarchy). Use on <Link>, <a> or <button>:
 *   <Link to="/login" className={btn.gold}>Log in</Link>
 * Every button is at least 48px tall (h-12) for easy tapping; `size.sm` is 44px.
 */
const base =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold select-none ' +
  'transition-[background-color,border-color,color,transform,box-shadow] duration-200 active:scale-[0.97] ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-2 ' +
  'disabled:pointer-events-none disabled:opacity-60'

export const btn = {
  /** Primary action — the only place gold is used as a fill. One per section. */
  gold: `${base} bg-gold text-navy shadow-sm hover:bg-gold-dark hover:shadow-md`,
  /** Secondary action on white backgrounds */
  outline: `${base} border border-navy/20 bg-white text-navy hover:border-navy/40 hover:bg-surface`,
  /** Navy fill — strong secondary */
  navy: `${base} bg-navy text-white hover:bg-navy-dark`,
  /** Low-emphasis action (no border) */
  ghost: `${base} text-navy hover:bg-accent`,
  /** Destructive (always behind a ConfirmDialog) */
  danger: `${base} bg-red-600 text-white hover:bg-red-700`,
  /** Destructive but low emphasis */
  dangerOutline: `${base} border border-rejected/40 bg-white text-red-700 hover:bg-danger-tint`,
  /** Secondary action on navy banners */
  outlineLight: `${base} border border-white/40 text-white hover:bg-white/10 focus-visible:ring-offset-navy`,
}

/** Smaller variants: combine like cn(btn.outline, size.sm) */
export const size = {
  sm: 'h-11 px-4 text-sm',
}

/** Round icon button (44px) with hover tint */
export const iconBtn =
  'relative inline-grid size-11 shrink-0 place-items-center rounded-full text-navy transition-[background-color,transform] duration-150 ' +
  'hover:bg-accent active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ocean'

/** White card container */
export const card = 'rounded-2xl border border-line bg-white shadow-soft'
