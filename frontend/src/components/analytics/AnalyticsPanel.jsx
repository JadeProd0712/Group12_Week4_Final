import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useReducedMotion } from 'motion/react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, Clock, Download, FileText, Minus, PieChart as PieIcon, Table2, Timer, TrendingUp, Users } from 'lucide-react'
import { downloadFile, fetchAnalytics } from '@/api/clearance'
import { SegmentedControl } from '@/components/common/Controls'
import LoadingButton from '@/components/common/LoadingButton'
import { LiveIndicator, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/utils'

/*
 * Registrar analytics (lazy-loaded: the chart library only downloads when this panel shows).
 *
 * Layout: phones 1 column · tablet 2 columns · desktop 12-column grid
 *   KPIs → Requests over time (wide) + Status donut → Documents + Weekday + Turnaround + Category
 *
 * Colors come from the theme tokens (CSS variables), never hard-coded hex.
 * Every chart has an aria-label summary and a hidden data table; desktop has "View as table".
 */

const RANGE_KEY = 'cleartrack:analytics-range'
const C = {
  navy: 'var(--color-navy)',
  ocean: 'var(--color-ocean)',
  gold: 'var(--color-gold)',
  line: 'var(--color-line)',
  slate: 'var(--color-slate)',
}
// status colors are reserved for statuses (same meaning as the badges)
const STATUS_COLOR = {
  SUBMITTED: 'var(--color-completed)',
  UNDER_REVIEW: 'var(--color-pending)',
  NEEDS_REVISION: 'var(--color-orange-500)', // matches the Needs Revision badge
  APPROVED: 'var(--color-approved)',
  READY_FOR_CLAIM: 'var(--color-green-700)',
  CLAIMED: 'var(--color-navy)',
  REJECTED: 'var(--color-rejected)',
  CANCELLED: 'var(--color-slate)',
}
const axisTick = { fontSize: 12, fill: C.slate }

function readRange() {
  try {
    return sessionStorage.getItem(RANGE_KEY) || '30d'
  } catch {
    return '30d'
  }
}

export default function AnalyticsPanel() {
  const [range, setRange] = useState(readRange)
  const [asTable, setAsTable] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const reduceMotion = useReducedMotion()
  const toast = useToast()
  const [exporting, setExporting] = useState(false)
  const query = useQuery({
    queryKey: ['registrar-analytics', range],
    queryFn: () => fetchAnalytics(range),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    placeholderData: (prev) => prev,
  })
  const d = query.data
  const animate = !reduceMotion

  const changeRange = (value) => {
    setRange(value)
    try {
      sessionStorage.setItem(RANGE_KEY, value)
    } catch {
      /* private mode: choice just isn't remembered */
    }
  }

  const onExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      await downloadFile('/registrar/analytics/', { range, export: 'csv' }, `cleartrack-summary-${range}.csv`)
      toast.success({ key: 'analytics-export', title: 'Summary downloaded', message: 'Open it in Excel or Google Sheets.' })
    } catch (error) {
      toast.error({ key: 'analytics-export', title: 'Couldn’t export', message: describeError(error) })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section aria-labelledby="analytics-title" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="analytics-title" className="text-xl font-extrabold text-navy">
            Analytics
          </h2>
          <p className="text-sm text-slate">{d ? `${formatDay(d.start)} – ${formatDay(d.end)}` : 'How requests are moving'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Date range"
            layoutId="analytics-range"
            className="w-full sm:w-64"
            value={range}
            onChange={changeRange}
            options={[
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
              { value: '90d', label: '90 days' },
            ]}
          />
          {isDesktop && (
            <button
              type="button"
              onClick={() => setAsTable((v) => !v)}
              aria-pressed={asTable}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-surface"
            >
              {asTable ? <BarChart3 className="size-4" aria-hidden /> : <Table2 className="size-4" aria-hidden />}
              {asTable ? 'View as charts' : 'View as table'}
            </button>
          )}
          <LoadingButton variant="outline" className="h-11 px-4 text-sm" icon={Download} loading={exporting} loadingText="Exporting…" onClick={onExport}>
            Export CSV
          </LoadingButton>
        </div>
      </div>

      {d?.has_demo_data && (
        <p className="rounded-xl bg-pending/12 p-3 text-sm font-medium text-amber-800">
          Includes FAKE demo history (references starting with CT-DEMO). Remove it with <code className="font-mono">python manage.py clear_demo_history</code>.
        </p>
      )}

      {query.isPending ? (
        <AnalyticsSkeleton />
      ) : query.isError && !d ? (
        <ErrorState title="Couldn’t load analytics" onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : (
        <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12', query.isFetching && 'opacity-80 transition-opacity')}>
          <Kpis kpis={d.kpis} />

          <SectionCard className="md:col-span-2 lg:col-span-8" title="Requests over time" description="Submitted vs claimed per day" icon={TrendingUp}>
            <TimeSeries data={d.series} animate={animate} asTable={asTable} />
          </SectionCard>

          <SectionCard className="lg:col-span-4" title="Where requests are now" description="Current status of every request" icon={PieIcon}>
            <StatusDonut data={d.status} animate={animate} asTable={asTable} />
          </SectionCard>

          <SectionCard className="lg:col-span-5" title="Most requested" description="Documents in this period" icon={FileText}>
            <Documents data={d.by_document} animate={animate} asTable={asTable} />
          </SectionCard>

          <SectionCard className="lg:col-span-3" title="Busiest day" description="Submissions per weekday" icon={CalendarDays}>
            <Weekdays data={d.by_weekday} animate={animate} asTable={asTable} />
          </SectionCard>

          <SectionCard className="lg:col-span-4" title="Turnaround" description="Average days per stage" icon={Timer}>
            <Turnaround data={d.turnaround} />
          </SectionCard>

          <SectionCard className="md:col-span-2 lg:col-span-12" title="Graduating vs transferring" description="Requests in this period" icon={Users}>
            <CategorySplit data={d.by_category} />
          </SectionCard>
        </div>
      )}
      {d && <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />}
    </section>
  )
}

/* ---------- pieces ---------- */

const shortDay = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric' })
function formatDay(iso) {
  return shortDay.format(new Date(`${iso}T00:00:00`))
}

function Kpis({ kpis }) {
  const items = [
    { key: 'submitted', label: 'Submitted', icon: FileText, goodWhen: 'up', unit: '' },
    { key: 'claimed', label: 'Claimed', icon: TrendingUp, goodWhen: 'up', unit: '' },
    { key: 'avg_turnaround_days', label: 'Avg. days to claim', icon: Clock, goodWhen: 'down', unit: ' days' },
    { key: 'open_now', label: 'Open right now', icon: BarChart3, goodWhen: null, unit: '' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 md:col-span-2 lg:col-span-12 lg:grid-cols-4">
      {items.map((item) => {
        const k = kpis[item.key]
        return (
          <div key={item.key} className="rounded-2xl border border-line bg-white p-4 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-9 place-items-center rounded-xl bg-ocean-tint text-ocean">
                <item.icon className="size-[18px]" aria-hidden />
              </span>
              <Trend change={k.change} goodWhen={item.goodWhen} />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-navy tabular-nums">
              {k.value ?? '—'}
              {k.value != null && item.unit && <span className="text-base font-bold text-slate">{item.unit}</span>}
            </p>
            <p className="text-sm font-medium text-slate">{item.label}</p>
            {item.goodWhen && <p className="mt-0.5 text-xs text-slate">vs previous period{k.previous != null ? `: ${k.previous}` : ''}</p>}
          </div>
        )
      })}
    </div>
  )
}

/** Arrow + % change. Color says good/bad; the arrow icon says up/down (never color alone). */
function Trend({ change, goodWhen }) {
  if (change == null || goodWhen == null) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-slate">
        <Minus className="size-3.5" aria-hidden /> <span className="sr-only">No comparison</span>—
      </span>
    )
  }
  const up = change > 0
  const flat = change === 0
  const good = flat ? null : (up && goodWhen === 'up') || (!up && goodWhen === 'down')
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
        good == null ? 'bg-surface text-slate' : good ? 'bg-approved/12 text-green-700' : 'bg-rejected/12 text-red-700',
      )}
      title={good == null ? 'No change' : good ? 'Better than the previous period' : 'Worse than the previous period'}
    >
      <Icon className="size-3.5" aria-hidden />
      {flat ? '0%' : `${up ? '+' : ''}${change}%`}
      <span className="sr-only">{good == null ? '' : good ? ' (better)' : ' (worse)'}</span>
    </span>
  )
}

function ChartBox({ label, height = 240, children }) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  )
}

/** Hidden by default (screen readers read it); shown when "View as table" is on. */
function DataTable({ caption, columns, rows, visible }) {
  return (
    <table className={cn('w-full text-left text-sm', visible ? 'mt-1' : 'sr-only')}>
      <caption className="sr-only">{caption}</caption>
      <thead className="text-xs font-bold tracking-wide text-slate uppercase">
        <tr>
          {columns.map((c) => (
            <th key={c} className="py-2 pr-3">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((cell, j) => (
              <td key={j} className="py-2 pr-3 text-ink tabular-nums">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ChartTooltip({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-lift">
      {label != null && <p className="font-semibold text-navy">{labelFormatter ? labelFormatter(label) : label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey ?? p.name} className="flex items-center gap-2 text-slate">
          <span className="size-2.5 rounded-full" style={{ background: p.color ?? p.payload?.fill }} aria-hidden />
          {p.name}: <strong className="text-ink tabular-nums">{p.value}</strong>
        </p>
      ))}
    </div>
  )
}

function TimeSeries({ data, animate, asTable }) {
  const total = data.reduce((s, r) => s + r.submitted, 0)
  const claimed = data.reduce((s, r) => s + r.claimed, 0)
  if (total === 0 && claimed === 0) return <EmptyState compact icon={TrendingUp} title="No requests in this period" message="Try a longer date range." />
  const table = <DataTable caption="Requests per day" columns={['Date', 'Submitted', 'Claimed']} rows={data.map((r) => [formatDay(r.date), r.submitted, r.claimed])} visible={asTable} />
  if (asTable) return <div className="max-h-72 overflow-y-auto">{table}</div>
  return (
    <>
      <ChartBox label={`Requests over time: ${total} submitted and ${claimed} claimed in this period.`} height={260}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="g-sub" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.ocean} stopOpacity={0.28} />
              <stop offset="100%" stopColor={C.ocean} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="g-claim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.gold} stopOpacity={0.35} />
              <stop offset="100%" stopColor={C.gold} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={C.line} vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatDay} tick={axisTick} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={40} />
          <Tooltip content={<ChartTooltip labelFormatter={formatDay} />} />
          <Area type="monotone" name="Submitted" dataKey="submitted" stroke={C.ocean} strokeWidth={2} fill="url(#g-sub)" isAnimationActive={animate} />
          <Area type="monotone" name="Claimed" dataKey="claimed" stroke="var(--color-gold-dark)" strokeWidth={2} fill="url(#g-claim)" isAnimationActive={animate} />
        </AreaChart>
      </ChartBox>
      <div className="mt-2 flex flex-wrap gap-4 text-sm text-slate">
        <Legend color={C.ocean} label={`Submitted (${total})`} />
        <Legend color={C.gold} label={`Claimed (${claimed})`} />
      </div>
      {table}
    </>
  )
}

function Legend({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  )
}

function StatusDonut({ data, animate, asTable }) {
  const rows = data.filter((s) => s.count > 0)
  const total = rows.reduce((s, r) => s + r.count, 0)
  if (!total) return <EmptyState compact icon={PieIcon} title="No requests yet" message="Statuses appear once students submit." />
  return (
    <>
      {!asTable && (
        <div className="relative">
          <ChartBox label={`Status breakdown of ${total} requests: ${rows.map((r) => `${r.label} ${r.count}`).join(', ')}.`} height={200}>
            <PieChart>
              <Pie data={rows} dataKey="count" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none" isAnimationActive={animate}>
                {rows.map((r) => (
                  <Cell key={r.status} fill={STATUS_COLOR[r.status]} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ChartBox>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center" aria-hidden>
            <div>
              <p className="text-2xl font-extrabold text-navy tabular-nums">{total}</p>
              <p className="text-xs font-medium text-slate">requests</p>
            </div>
          </div>
        </div>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
        {rows.map((r) => (
          <li key={r.status} className="flex min-w-0 items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[r.status] }} aria-hidden />
            <span className="truncate text-slate">{r.label}</span>
            <span className="ml-auto font-semibold text-ink tabular-nums">{r.count}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Documents({ data, animate, asTable }) {
  if (!data.length) return <EmptyState compact icon={FileText} title="No requests in this period" message="Try a longer date range." />
  const table = <DataTable caption="Requests by document" columns={['Document', 'Requests']} rows={data.map((r) => [r.label, r.count])} visible={asTable} />
  if (asTable) return table
  // short labels so bars stay readable on phones ("Transcript of Records (TOR)" → "Transcript of Records")
  const rows = data.map((r) => ({ ...r, short: r.label.replace(/\s*\(.*\)$/, '').replace(/^Certificat(e|ion) of /, 'Cert. of ') }))
  return (
    <>
      <ChartBox label={`Most requested: ${data.map((r) => `${r.label} ${r.count}`).join(', ')}.`} height={Math.max(160, rows.length * 36)}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={C.line} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="short" width={128} tick={axisTick} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-ocean-tint)' }} />
          <Bar dataKey="count" name="Requests" fill={C.ocean} radius={[0, 6, 6, 0]} barSize={18} isAnimationActive={animate} />
        </BarChart>
      </ChartBox>
      {table}
    </>
  )
}

function Weekdays({ data, animate, asTable }) {
  const max = Math.max(...data.map((r) => r.count))
  if (!max) return <EmptyState compact icon={CalendarDays} title="No requests in this period" />
  const peak = data.find((r) => r.count === max)
  const table = <DataTable caption="Submissions per weekday" columns={['Day', 'Requests']} rows={data.map((r) => [r.day, r.count])} visible={asTable} />
  if (asTable) return table
  return (
    <>
      <ChartBox label={`Busiest day is ${peak.day} with ${peak.count} submissions.`} height={200}>
        <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
          <CartesianGrid stroke={C.line} vertical={false} />
          <XAxis dataKey="day" tick={axisTick} tickLine={false} axisLine={false} interval={0} />
          <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={36} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-ocean-tint)' }} />
          <Bar dataKey="count" name="Requests" radius={[6, 6, 0, 0]} isAnimationActive={animate}>
            {data.map((r) => (
              <Cell key={r.day} fill={r.count === max ? C.gold : C.ocean} />
            ))}
          </Bar>
        </BarChart>
      </ChartBox>
      <p className="mt-2 text-sm text-slate">
        Busiest: <strong className="text-navy">{peak.day}</strong> (gold bar)
      </p>
      {table}
    </>
  )
}

function Turnaround({ data }) {
  const measured = data.stages.filter((s) => s.days != null)
  if (!measured.length) return <EmptyState compact icon={Timer} title="Not enough finished requests" message="Averages appear once requests move through each stage." />
  const max = Math.max(...measured.map((s) => s.days), 0.1)
  return (
    <div>
      <ol className="space-y-4">
        {data.stages.map((s) => {
          const slow = s.key === data.slowest
          return (
            <li key={s.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className={cn('font-semibold', slow ? 'text-navy' : 'text-ink')}>{s.label}</span>
                <span className="font-bold text-navy tabular-nums">{s.days == null ? '—' : `${s.days} d`}</span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-accent">
                <div className={cn('h-full rounded-full', slow ? 'bg-gold' : 'bg-ocean')} style={{ width: `${s.days == null ? 0 : Math.max(4, (s.days / max) * 100)}%` }} />
              </div>
              {slow && <p className="mt-1 text-xs font-semibold text-gold-ink">Slowest stage</p>}
            </li>
          )
        })}
      </ol>
      <p className="mt-4 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
        Submit to claim: <strong>{data.overall_days == null ? '—' : `${data.overall_days} days`}</strong> on average. Lower is better.
      </p>
    </div>
  )
}

function CategorySplit({ data }) {
  const total = data.reduce((s, r) => s + r.count, 0)
  if (!total) return <EmptyState compact icon={Users} title="No requests in this period" />
  const [g, t] = data
  const gp = Math.round((g.count / total) * 100)
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full bg-accent" role="img" aria-label={`Graduating ${g.count} (${gp}%), Transferring ${t.count} (${100 - gp}%).`}>
        <div className="h-full bg-navy" style={{ width: `${gp}%` }} />
        <div className="h-full bg-gold" style={{ width: `${100 - gp}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-3 text-sm">
        <Legend color={C.navy} label={`Graduating: ${g.count} (${gp}%)`} />
        <Legend color={C.gold} label={`Transferring: ${t.count} (${100 - gp}%)`} />
      </div>
    </div>
  )
}

function AnalyticsSkeleton() {
  return (
    <div role="status" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
      <span className="sr-only">Loading analytics…</span>
      <div className="grid grid-cols-2 gap-3 md:col-span-2 lg:col-span-12 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl md:col-span-2 lg:col-span-8" />
      <Skeleton className="h-80 rounded-2xl lg:col-span-4" />
      <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
      <Skeleton className="h-64 rounded-2xl lg:col-span-3" />
      <Skeleton className="h-64 rounded-2xl lg:col-span-4" />
    </div>
  )
}
