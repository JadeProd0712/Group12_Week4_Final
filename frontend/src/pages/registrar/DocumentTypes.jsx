import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronRight, Copy, FilePlus2, FileSearch, Pencil, Trash2 } from 'lucide-react'
import { deleteDocumentType, documentTypeAction, fetchDocumentTypes, reorderDocumentTypes } from '@/api/clearance'
import { FilterChips, SearchBar, Toolbar } from '@/components/common/Controls'
import { ConfirmDialog } from '@/components/common/Overlay'
import { Page, PageHeader } from '@/components/common/Page'
import { ListSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import DocIcon from '@/components/common/DocIcon'
import { useToast } from '@/hooks/useToast'
import { useUrlState } from '@/hooks/useUrlState'
import { describeError } from '@/lib/errors'
import { formatMoney, plural } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'
import { RowMenu } from './Students'

/*
 * Document types = what students can request, with their own form and checklist.
 * The registrar adds, edits, duplicates, reorders, archives and (when never used) deletes them.
 * Order here = order of the tiles in the student's New request wizard.
 */

const AUDIENCE = { BOTH: 'Graduating & transferring', GRADUATING: 'Graduating only', TRANSFERRING: 'Transferring only' }

export default function DocumentTypes() {
  const [state, setState] = useUrlState({ q: '', status: 'active' })
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirm, setConfirm] = useState(null) // { doc, kind: 'archive' | 'delete' }
  const query = useQuery({ queryKey: ['document-types', state], queryFn: () => fetchDocumentTypes(state) })
  const rows = query.data ?? []
  const canReorder = state.status === 'active' && !state.q

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['document-types'] })
    queryClient.invalidateQueries({ queryKey: ['options'] })
  }

  const action = useMutation({
    mutationFn: ({ doc, kind }) => (kind === 'delete' ? deleteDocumentType(doc.id) : documentTypeAction(doc.id, kind)),
    onSuccess: (data, { doc, kind }) => {
      refresh()
      setConfirm(null)
      const msg = {
        archive: ['Archived', `${doc.name} is hidden from new requests. Old requests keep it.`],
        restore: ['Restored', `${doc.name} is available again.`],
        delete: ['Deleted', doc.name],
        duplicate: ['Duplicated', `Now edit “${data?.name}”.`],
      }[kind]
      toast.success({ key: `doc-${kind}`, title: msg[0], message: msg[1] })
      if (kind === 'duplicate') navigate(`/registrar/document-types/${data.id}`)
    },
    onError: (error, { kind }) => toast.error({ key: `doc-${kind}`, title: 'Couldn’t update', message: describeError(error) }),
  })

  const move = useMutation({
    mutationFn: reorderDocumentTypes,
    onMutate: async (ids) => {
      // move it on screen immediately, then save
      const key = ['document-types', state]
      const before = queryClient.getQueryData(key)
      queryClient.setQueryData(key, ids.map((id) => before.find((d) => d.id === id)))
      return { before, key }
    },
    onError: (error, _ids, ctx) => {
      queryClient.setQueryData(ctx.key, ctx.before)
      toast.error({ key: 'reorder', title: 'Couldn’t change the order', message: describeError(error) })
    },
    onSettled: refresh,
  })
  const shift = (index, by) => {
    const ids = rows.map((d) => d.id)
    const [item] = ids.splice(index, 1)
    ids.splice(index + by, 0, item)
    move.mutate(ids)
  }

  const menu = (doc) =>
    [
      { label: 'Edit', icon: Pencil, onClick: () => navigate(`/registrar/document-types/${doc.id}`) },
      { label: 'Duplicate', icon: Copy, onClick: () => action.mutate({ doc, kind: 'duplicate' }) },
      doc.archived_at
        ? { label: 'Restore', icon: ArchiveRestore, onClick: () => action.mutate({ doc, kind: 'restore' }) }
        : { label: 'Archive', icon: Archive, onClick: () => setConfirm({ doc, kind: 'archive' }) },
      doc.can_delete && { label: 'Delete', icon: Trash2, danger: true, onClick: () => setConfirm({ doc, kind: 'delete' }) },
    ].filter(Boolean)

  return (
    <Page width="form">
      <PageHeader
        eyebrow="System"
        title="Document types"
        description="What students can request, each with its own form and checklist."
        action={
          <Link to="/registrar/document-types/new" className={btn.gold}>
            <FilePlus2 className="size-4" aria-hidden /> New document type
          </Link>
        }
      />
      <div className="space-y-3">
        <Toolbar>
          <SearchBar value={state.q} onChange={(q) => setState({ q })} placeholder="Search document types" />
        </Toolbar>
        <FilterChips
          layoutId="doctype-chip"
          value={state.status}
          onChange={(status) => setState({ status })}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'archived', label: 'Archived' },
            { value: 'all', label: 'All' },
          ]}
        />
      </div>

      {query.isPending ? (
        <ListSkeleton count={5} />
      ) : query.isError ? (
        <ErrorState title="Couldn’t load document types" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : rows.length === 0 ? (
        state.q ? (
          <EmptyState icon={FileSearch} title="No matching document types" message="Try another word." action={<button type="button" className={btn.outline} onClick={() => setState({ q: '' })}>Clear search</button>} />
        ) : state.status === 'archived' ? (
          <EmptyState icon={Archive} title="Nothing archived" message="Archived document types appear here and can be restored." />
        ) : (
          <EmptyState icon={FilePlus2} title="No document types yet" message="Add the first document students can request." action={<Link to="/registrar/document-types/new" className={btn.gold}>New document type</Link>} />
        )
      ) : (
        <>
          <p className="text-sm font-medium text-slate">
            {plural(rows.length, 'document type')}
            {canReorder && ' · use the arrows to set the order students see'}
          </p>
          <motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="space-y-3">
            {rows.map((doc, i) => {
              return (
                <motion.li key={doc.id} variants={fadeUp} layout className={cn(card, 'flex items-center gap-2 p-3 sm:gap-3 sm:p-4', doc.archived_at && 'opacity-75')}>
                  {canReorder && (
                    <div className="flex flex-col">
                      <button type="button" onClick={() => shift(i, -1)} disabled={i === 0 || move.isPending} className="grid size-9 place-items-center rounded-lg text-slate hover:bg-accent disabled:opacity-30" aria-label={`Move ${doc.name} up`}>
                        <ArrowUp className="size-4" aria-hidden />
                      </button>
                      <button type="button" onClick={() => shift(i, 1)} disabled={i === rows.length - 1 || move.isPending} className="grid size-9 place-items-center rounded-lg text-slate hover:bg-accent disabled:opacity-30" aria-label={`Move ${doc.name} down`}>
                        <ArrowDown className="size-4" aria-hidden />
                      </button>
                    </div>
                  )}
                  <Link to={`/registrar/document-types/${doc.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ocean-tint text-ocean">
                      <DocIcon name={doc.icon} className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-navy">{doc.name}</span>
                      <span className="block truncate text-sm text-slate">
                        {AUDIENCE[doc.categories_allowed]} · {plural(doc.form_fields.length, 'question')} · {plural(doc.requirements.length, 'requirement')}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1.5 text-xs font-semibold">
                        {doc.archived_at ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-slate">Archived</span>
                        ) : (
                          <span className="rounded-full bg-approved/12 px-2 py-0.5 text-green-700">Active</span>
                        )}
                        <span className="rounded-full bg-surface px-2 py-0.5 text-slate">v{doc.version}</span>
                        {doc.usage_count > 0 && <span className="rounded-full bg-surface px-2 py-0.5 text-slate">{plural(doc.usage_count, 'request')}</span>}
                        {doc.fee_amount && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-gold-ink">{formatMoney(doc.fee_amount)}</span>}
                      </span>
                    </span>
                    <ChevronRight className="hidden size-5 shrink-0 text-slate sm:block" aria-hidden />
                  </Link>
                  <RowMenu label={`Actions for ${doc.name}`} items={menu(doc)} />
                </motion.li>
              )
            })}
          </motion.ul>
        </>
      )}

      <ConfirmDialog
        open={confirm?.kind === 'archive'}
        onClose={() => !action.isPending && setConfirm(null)}
        onConfirm={() => action.mutate(confirm)}
        loading={action.isPending}
        icon={Archive}
        title={`Archive ${confirm?.doc.name}?`}
        description="Students can’t choose it for new requests. Requests that already use it don’t change. You can restore it anytime."
        confirmLabel="Archive"
        loadingText="Archiving…"
      />
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        onClose={() => !action.isPending && setConfirm(null)}
        onConfirm={() => action.mutate(confirm)}
        loading={action.isPending}
        tone="danger"
        title={`Delete ${confirm?.doc.name}?`}
        description="It was never used by a request, so it can be deleted. This can’t be undone."
        confirmLabel="Delete"
        loadingText="Deleting…"
      />
    </Page>
  )
}
