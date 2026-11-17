import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Bell, BellRing, CheckCheck } from 'lucide-react'
import { markNotificationsRead } from '@/api/clearance'
import { Sheet } from '@/components/common/Overlay'
import Skeleton from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { TONE, statusMeta } from '@/config/status'
import { timeAgo } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { cn } from '@/lib/utils'

/** The bell's panel: newest first, unread dot, tap to open the request, "Mark all as read". */
export default function NotificationsSheet({ open, onClose, query, role }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const items = query.data?.results ?? []
  const unread = query.data?.unread ?? 0

  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: (data, variables) => {
      // Update the bell instantly without waiting for the next poll
      queryClient.setQueryData(['notifications'], (old) =>
        old && {
          ...old,
          unread: data.unread,
          results: old.results.map((n) => (variables.all || variables.ids?.includes(n.id) ? { ...n, is_read: true } : n)),
        },
      )
    },
  })

  const openItem = (n) => {
    if (!n.is_read) markRead.mutate({ ids: [n.id] })
    onClose()
    if (n.request) navigate(role === 'STUDENT' ? `/student/requests/${n.request}` : `/registrar/requests/${n.request}`)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      icon={BellRing}
      title="Notifications"
      description={unread ? `${unread} unread` : 'You’re all caught up'}
      footer={
        <div className="flex flex-col gap-2">
        {unread > 0 && (
          <button
            type="button"
            onClick={() => markRead.mutate({ all: true })}
            disabled={markRead.isPending}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-navy/20 font-semibold text-navy hover:bg-surface disabled:opacity-60"
          >
            <CheckCheck className="size-5" aria-hidden />
            {markRead.isPending ? 'Marking…' : 'Mark all as read'}
          </button>
        )}
          <button
            type="button"
            onClick={() => {
              onClose()
              navigate(role === 'STUDENT' ? '/student/notifications' : '/registrar/notifications')
            }}
            className="h-11 rounded-full text-sm font-semibold text-ocean hover:bg-accent"
          >
            See all notifications
          </button>
        </div>
      }
    >
      {query.isPending ? (
        <div className="space-y-3" role="status">
          <span className="sr-only">Loading notifications…</span>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3 p-2">
              <Skeleton className="size-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3.5 w-5/6" />
              </div>
            </div>
          ))}
        </div>
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load notifications" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : items.length === 0 ? (
        <EmptyState compact icon={Bell} title="No notifications yet" message="Status updates about your requests will appear here." />
      ) : (
        <motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="-mx-2 space-y-1">
          {items.map((n) => {
            const meta = statusMeta(n.kind)
            const Icon = meta.icon
            return (
              <motion.li key={n.id} variants={fadeUp}>
                <button
                  type="button"
                  onClick={() => openItem(n)}
                  className={cn(
                    'flex w-full gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-surface',
                    !n.is_read && 'bg-ocean-tint/70',
                  )}
                >
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', TONE[meta.tone]?.soft)}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      <span className={cn('flex-1 text-[15px] text-navy', n.is_read ? 'font-semibold' : 'font-bold')}>{n.title}</span>
                      {!n.is_read && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-ocean" aria-label="Unread" />}
                    </span>
                    {n.message && <span className="mt-0.5 line-clamp-3 block text-sm text-slate">{n.message}</span>}
                    <span className="mt-1 block text-xs font-medium text-slate">{timeAgo(n.created_at)}</span>
                  </span>
                </button>
              </motion.li>
            )
          })}
        </motion.ul>
      )}
    </Sheet>
  )
}
