/* global __APP_VERSION__ */

/** Tiny "v591243f · Nov 17 14:05" so you can tell which deploy you're looking at. */
export default function VersionStamp({ className = '' }) {
  return (
    <p className={`text-[11px] text-slate/70 ${className}`} aria-label="App version">
      v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}
    </p>
  )
}
