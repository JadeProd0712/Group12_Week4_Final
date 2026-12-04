import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Ban, CheckCircle2, ChevronRight, Clock, MoreVertical, Pencil, Send, Upload, UserPlus, Users, UserSearch } from 'lucide-react'
import { fetchStudentSummaryCounts, fetchStudents } from '@/api/clearance'
import { Avatar } from '@/components/common/Brand'
import { ActiveFilters, FilterButton, FilterChips, Pagination, SearchBar, SortSelect, Toolbar } from '@/components/common/Controls'
import { SelectField } from '@/components/common/FormField'
import { Sheet } from '@/components/common/Overlay'
import { Page, PageHeader, StatGrid, SummaryStat } from '@/components/common/Page'
import { ListSkeleton, StatsSkeleton, TableSkeleton } from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import StatusBadge from '@/components/common/StatusBadge'
import { StudentFormSheet, useStudentActions } from '@/components/students/StudentParts'
import { CATEGORIES } from '@/config/status'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useUrlState } from '@/hooks/useUrlState'
import { plural } from '@/lib/format'
import { fadeUp, stagger } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Student roster (the source of every student account).
 * header (Add student · Import) → account-status stats (tap = filter) → search · Filters · Sort
 * → status chips → table (desktop) / cards (phones) → pagination.
 */

const DEFAULTS = { q: '', account_status: '', category: '', program: '', ordering: 'name', page: 1 }
const STATUS_CHIPS = [
  { value: '', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'NOT_ACTIVATED', label: 'Not activated' },
  { value: 'DISABLED', label: 'Disabled' },
]
const SORTS = [
  { value: 'name', label: 'Name A–Z' },
  { value: '-name', label: 'Name Z–A' },
  { value: 'student_id', label: 'Student ID' },
  { value: 'newest', label: 'Newest added' },
]

export default function Students() {
  const [state, setState] = useUrlState(DEFAULTS)
  const [form, setForm] = useState(null) // null | { student? }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const actions = useStudentActions()
  const navigate = useNavigate()

  const summary = useQuery({ queryKey: ['students-summary'], queryFn: fetchStudentSummaryCounts })
  const query = useQuery({ queryKey: ['students', state], queryFn: () => fetchStudents(state), placeholderData: keepPreviousData })
  const rows = query.data?.results ?? []

  const advanced = [
    state.category && { key: 'category', label: CATEGORIES[state.category], onRemove: () => setState({ category: '' }) },
    state.program && { key: 'program', label: state.program, onRemove: () => setState({ program: '' }) },
  ].filter(Boolean)
  const filtered = Boolean(state.q || state.account_status || advanced.length)
  const clearAll = () => setState({ q: '', account_status: '', category: '', program: '' })
  const s = summary.data

  const rowActions = (student) => [
    { label: 'Edit details', icon: Pencil, onClick: () => setForm({ student }) },
    student.account_status !== 'DISABLED' && {
      label: student.account_status === 'NOT_ACTIVATED' ? 'Send activation link' : 'Send reset link',
      icon: Send,
      onClick: () => actions.openLink(student),
    },
    {
      label: student.account_status === 'DISABLED' ? 'Enable account' : 'Disable account',
      icon: student.account_status === 'DISABLED' ? CheckCircle2 : Ban,
      danger: student.account_status !== 'DISABLED',
      onClick: () => actions.openToggle(student),
    },
  ].filter(Boolean)

  return (
    <Page>
      <PageHeader
        eyebrow="Students"
        title="Student roster"
        description="Graduating and transferring students who can use ClearTrack."
        action={
          <>
            <Link to="/registrar/students/import" className={btn.outline}>
              <Upload className="size-4" aria-hidden /> Import
            </Link>
            <button type="button" className={btn.gold} onClick={() => setForm({})}>
              <UserPlus className="size-4" aria-hidden /> Add student
            </button>
          </>
        }
      />

      {summary.isPending ? (
        <StatsSkeleton count={4} />
      ) : s ? (
        <StatGrid>
          <SummaryStat icon={Users} label="All students" value={s.total} tone="navy" to="/registrar/students" active={!state.account_status} />
          <SummaryStat icon={CheckCircle2} label="Active" value={s.active} tone="green" to="/registrar/students?account_status=ACTIVE" active={state.account_status === 'ACTIVE'} />
          <SummaryStat icon={Clock} label="Not activated" value={s.not_activated} tone="amber" to="/registrar/students?account_status=NOT_ACTIVATED" active={state.account_status === 'NOT_ACTIVATED'} />
          <SummaryStat icon={Ban} label="Disabled" value={s.disabled} tone="navy" to="/registrar/students?account_status=DISABLED" active={state.account_status === 'DISABLED'} />
        </StatGrid>
      ) : null}

      <div className="space-y-3">
        <Toolbar>
          <SearchBar value={state.q} onChange={(q) => setState({ q })} placeholder="Search name, Student ID, email or program" />
          <FilterButton count={advanced.length} onClick={() => setFiltersOpen(true)} />
          <SortSelect value={state.ordering} onChange={(ordering) => setState({ ordering })} options={SORTS} />
        </Toolbar>
        <FilterChips layoutId="student-chip" options={STATUS_CHIPS} value={state.account_status} onChange={(account_status) => setState({ account_status })} />
        <ActiveFilters items={advanced} onClear={clearAll} />
      </div>

      {query.isPending ? (
        isDesktop ? <TableSkeleton columns={5} /> : <ListSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState title="Couldn’t load the roster" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={UserSearch}
            title="No matching students"
            message="Check the spelling or clear the filters."
            action={
              <button type="button" className={btn.outline} onClick={clearAll}>
                Clear filters
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={Users}
            title="No students yet"
            message="Add students one by one, or import your list from a CSV or Excel file."
            action={
              <Link to="/registrar/students/import" className={btn.gold}>
                <Upload className="size-4" aria-hidden /> Import students
              </Link>
            }
          />
        )
      ) : (
        <>
          <p className="text-sm font-medium text-slate" aria-live="polite">
            {plural(query.data.count, 'student')}
          </p>
          {isDesktop ? (
            <div className={cn(card, 'overflow-x-auto')}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-surface text-xs font-bold tracking-wide text-slate uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-5 py-3.5">Program</th>
                    <th className="px-5 py-3.5">Account</th>
                    <th className="px-5 py-3.5">Open requests</th>
                    <th className="w-14 px-3" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((st) => (
                    <tr key={st.id} className="group cursor-pointer transition-colors hover:bg-ocean-tint/60" onClick={() => navigate(`/registrar/students/${st.id}`)}>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={st.full_name} className="size-9 text-xs" />
                          <div className="min-w-0">
                            <Link to={`/registrar/students/${st.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-navy hover:underline">
                              {[st.last_name, st.first_name].filter(Boolean).join(', ') || st.full_name}
                            </Link>
                            <p className="truncate text-slate">
                              {st.student_id} · {st.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-56 truncate px-5 py-3.5 text-slate">{st.program}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge account={st.account_status} />
                      </td>
                      <td className="px-5 py-3.5 text-slate tabular-nums">{st.active_requests}</td>
                      <td className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <RowMenu label={`Actions for ${st.full_name}`} items={rowActions(st)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-3">
              {rows.map((st) => (
                <motion.li key={st.id} variants={fadeUp} className={cn(card, 'flex items-center gap-3 p-4')}>
                  <Link to={`/registrar/students/${st.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={st.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-navy">
                        {[st.last_name, st.first_name].filter(Boolean).join(', ') || st.full_name}
                      </p>
                      <p className="truncate text-sm text-slate">{st.student_id}</p>
                      <StatusBadge account={st.account_status} className="mt-1.5" />
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-slate" aria-hidden />
                  </Link>
                  <RowMenu label={`Actions for ${st.full_name}`} items={rowActions(st)} />
                </motion.li>
              ))}
            </motion.ul>
          )}
          <Pagination page={state.page} count={query.data.count} onChange={(page) => setState({ page })} noun="students" />
        </>
      )}

      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} state={state} programs={s?.programs ?? []} onApply={setState} />
      <StudentFormSheet open={form !== null} student={form?.student} onClose={() => setForm(null)} />
      {actions.dialogs}
    </Page>
  )
}

/** "⋯" row menu: a small dropdown on desktop, a bottom sheet on phones. */
export function RowMenu({ label, items }) {
  const [open, setOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const list = (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item.label}>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              item.onClick()
            }}
            className={cn(
              'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold',
              item.danger ? 'text-red-700 hover:bg-danger-tint' : 'text-navy hover:bg-accent',
            )}
          >
            <item.icon className={cn('size-5', item.danger ? '' : 'text-ocean')} aria-hidden />
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  )
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className="grid size-11 place-items-center rounded-full text-slate hover:bg-accent hover:text-navy"
      >
        <MoreVertical className="size-5" aria-hidden />
      </button>
      {isDesktop ? (
        open && (
          <>
            <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
            <motion.div
              role="menu"
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.15 }}
              onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
              className="absolute top-full right-0 z-50 mt-1 w-60 origin-top-right rounded-2xl border border-line bg-white p-2 shadow-lift"
            >
              {list}
            </motion.div>
          </>
        )
      ) : (
        <Sheet open={open} onClose={() => setOpen(false)} title="Actions" description={label.replace('Actions for ', '')}>
          {list}
        </Sheet>
      )}
    </div>
  )
}

function FilterSheet({ open, onClose, state, programs, onApply }) {
  const [draft, setDraft] = useState(state)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setDraft(state)
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filters"
      description="Narrow the roster by category and program."
      footer={
        <div className="flex gap-2">
          <button type="button" className={btn.outline} onClick={() => setDraft((d) => ({ ...d, category: '', program: '' }))}>
            Reset
          </button>
          <button
            type="button"
            className={cn(btn.gold, 'flex-1')}
            onClick={() => {
              onApply({ category: draft.category, program: draft.program })
              onClose()
            }}
          >
            Show results
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <SelectField
          id="sf-category"
          label="Category"
          placeholder="All categories"
          value={draft.category}
          onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
          options={Object.entries(CATEGORIES).map(([value, label]) => ({ value, label }))}
        />
        <SelectField
          id="sf-program"
          label="Program"
          placeholder="All programs"
          value={draft.program}
          onChange={(e) => setDraft((d) => ({ ...d, program: e.target.value }))}
          options={programs.map((p) => ({ value: p, label: p }))}
        />
      </div>
    </Sheet>
  )
}
