import Seal from './Seal'

/** Branded loading screen shown while we check if the user is already logged in. */
export default function FullPageLoader({ label = 'Checking your session…' }) {
  return (
    <div role="status" className="grid min-h-svh place-items-center bg-surface bg-dots px-5">
      <div className="flex flex-col items-center gap-4">
        <Seal className="size-14 animate-pulse motion-reduce:animate-none" />
        <p className="text-sm font-medium text-slate">{label}</p>
      </div>
    </div>
  )
}
