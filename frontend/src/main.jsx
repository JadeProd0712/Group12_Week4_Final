import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import './index.css'
import App from './App.jsx'

// PWA: register the service worker in production builds only (in dev it would cache stale files)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

// Dev only: console warning if any page scrolls sideways (removed from the production build)
if (import.meta.env.DEV) import('./lib/devOverflowCheck').then((m) => m.startOverflowCheck())

// TanStack Query handles fetching, caching and (later) live polling.
const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": if the OS has "reduce motion" on, Motion skips
        movement animations app-wide (fades still work). */}
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
)
