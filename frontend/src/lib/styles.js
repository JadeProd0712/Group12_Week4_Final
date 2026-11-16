/**
 * Shared button looks. Use on <Link>, <a> or <button>:
 *   <Link to="/register" className={btn.gold}>Student Sign Up</Link>
 * Every button is at least 48px tall (h-12) for easy tapping.
 */
const base =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold ' +
  'transition-[background-color,border-color,transform,box-shadow] duration-200 active:scale-[0.98] ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-2'

export const btn = {
  /** Primary action — the only place gold is used as a fill */
  gold: `${base} bg-gold text-navy shadow-sm hover:bg-gold-dark`,
  /** Secondary action on white backgrounds */
  outline: `${base} border border-navy/20 bg-white text-navy hover:border-navy/40 hover:bg-surface`,
  /** Low-emphasis action (no border) */
  ghost: `${base} text-navy hover:bg-accent`,
  /** Secondary action on navy banners */
  outlineLight: `${base} border border-white/40 text-white hover:bg-white/10 focus-visible:ring-offset-navy`,
}
