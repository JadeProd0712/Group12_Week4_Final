import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import Seal from '@/components/common/Seal'
import { btn } from '@/lib/styles'

/** 404. `inShell` = shown inside the signed-in layout (no full-screen height, link to your home). */
export default function NotFound({
  title = 'Page not found',
  message = 'The page you’re looking for doesn’t exist or was moved.',
  inShell = false,
}) {
  return (
    <main className={inShell ? 'grid place-items-center px-5 py-16' : 'grid min-h-svh place-items-center bg-surface bg-dots px-5'}>
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-soft">
        <Seal className="mx-auto size-12" />
        <h1 className="mt-5 text-2xl font-extrabold text-navy">{title}</h1>
        <p className="mt-2 text-slate">{message}</p>
        <Link to={inShell ? '..' : '/'} relative="path" className={`${btn.gold} mt-6 w-full`}>
          <ArrowLeft className="size-4" aria-hidden /> {inShell ? 'Go back' : 'Back to home'}
        </Link>
      </div>
    </main>
  )
}
