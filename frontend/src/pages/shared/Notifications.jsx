import { useNavigate } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Bell, CheckCheck } from 'lucide-react'
import { fetchNotifications, markNotificationsRead } from '@/api/clearance'
import { FilterChips, Pagination } from '@/components/common/Controls'
import LoadingButton from '@/components/common/LoadingButton'
import { LiveIndicator, Page, PageHeader } from '@/components/common/Page'
import { ListSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { TONE, statusMeta } from '@/config/status'
import { live } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { useUrlState } from '@/hooks/useUrlState'
import { describeError } from '@/lib/errors'
import { formatDateTime, timeAgo } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/** Full notifications page (both roles): All / Unread, mark all as read, tap to open the request. */
export default function Notifications() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [state, setState] = useUrlState({ unread: '', page: 1 })
  const query = useQuery({
    queryKey: ['notifications-page', state],
    queryFn: () => fetchNotifications({ unread: state.unread, page: state.page }),
    placeholderData: keepPreviousData,
    ...live,
  })
  const items = query.data?.results ?? []
  const unread = query.data?.unread ?? 0

  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] }) // the bell
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] })
      if (vars.all) toast.success({ key: 'mark-read', title: 'All caught up', message: 'Every notification is marked as read.' })
    },
    onError: (error) => toast.error({ key: 'mark-read', title: 'Couldn’t update', message: describeError(error) }),
  })

  const open = (n) => {
    if (!n.is_read) markRead.mutate({ ids: [n.id] })
    if (n.request) navigate(user.role === 'STUDENT' ? `/student/requests/${n.request}` : `/registrar/requests/${n.request}`)
  }

  return (
    <Page width="form">
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        description={unread ? `${unread} unread` : 'You’re all caught up.'}
        action={
          <LoadingButton variant="outline" icon={CheckCheck} loading={markRead.isPending && markRead.variables?.all} loadingText="Marking…" disabled={!unread} onClick={() => markRead.mutate({ all: true })}>
            Mark all as read
          </LoadingButton>
        }
      />
      <FilterChips
        layoutId="notif-chip"
        value={state.unread}
        onChange={(v) => setState({ unread: v })}
        options={[
          { value: '', label: 'All' },
          { value: '1', label: 'Unread', count: unread },
        ]}
      />

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load notifications" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={state.unread ? 'No unread notifications' : 'No notifications yet'}
          message={user.role === 'STUDENT' ? 'Updates about your requests will appear here.' : 'New submissions and student actions will appear here.'}
        />
      ) : (
        <>
          <motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className={cn(card, 'divide-y divide-line overflow-hidden')}>
            {items.map((n) => {
              const meta = statusMeta(n.kind)
              const Icon = meta.icon
              return (
                <motion.li key={n.id} variants={fadeUp}>
                  <button type="button" onClick={() => open(n)} className={cn('flex w-full gap-3 p-4 text-left transition-colors hover:bg-surface', !n.is_read && 'bg-ocean-tint/60')}>
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', TONE[meta.tone]?.soft)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-2">
                        <span className={cn('flex-1 text-navy', n.is_read ? 'font-semibold' : 'font-bold')}>{n.title}</span>
                        {!n.is_read && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-ocean" aria-label="Unread" />}
                      </span>
                      {n.message && <span className="mt-0.5 block text-sm text-slate">{n.message}</span>}
                      <time dateTime={n.created_at} title={formatDateTime(n.created_at)} className="mt-1 block text-xs font-medium text-slate">
                        {timeAgo(n.created_at)}
                      </time>
                    </span>
                  </button>
                </motion.li>
              )
            })}
          </motion.ul>
          <Pagination page={state.page} count={query.data.count} onChange={(page) => setState({ page })} noun="notifications" />
        </>
      )}
      <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />
    </Page>
  )
}
