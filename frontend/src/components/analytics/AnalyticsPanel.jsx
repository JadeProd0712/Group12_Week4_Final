import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useReducedMotion } from 'motion/react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, Check, Clock, Download, FileText, GraduationCap, Minus, PieChart as PieIcon, Table2, Timer, TrendingUp, Users } from 'lucide-react'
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
 * Layout: phones 1 column · tablet 2 · desktop 12-column grid
 *   KPIs → Requests over time (8) + Status (4) → Most requested (4) + Busiest day (4) + Turnaround (4)
 *   → Requests by course (12) → Category
 *
 * Honest charts:
 *   - sparse data → bars (a smooth curve would invent values between days that had nothing)
 *   - turnaround averages need at least 3 finished requests, otherwise "Not enough data yet"
 * Colors come from the theme tokens (CSS variables). Every chart has an aria summary + table view.
 */

const RANGE_KEY = 'cleartrack:analytics-range'
const C = { navy: 'var(--color-navy)', ocean: 'var(--color-ocean)', gold: 'var(--color-gold)', goldDark: 'var(--color-gold-dark)', line: 'var(--color-line)', slate: 'var(--color-slate)' }
const STATUS_COLOR = {
  SUBMITTED: 'var(--color-completed)',
  UNDER_REVIEW: 'var(--color-pending)',
  NEEDS_REVISION: 'var(--color-orange-500)',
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
      /* private mode: the choice just isn't remembered */
    }
  }

  const onExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const name = await downloadFile('/registrar/analytics/', { range, export: 'csv' }, `cleartrack-summary-${range}.csv`)
      toast.success({ key: 'analytics-export', title: 'Summary downloaded', message: `${name} · open it in Excel or Google Sheets.` })
    } catch (error) {
      toast.error({ key: 'analytics-export', title: 'Couldn’t export', message: describeError(error) })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section id="analytics" aria-labelledby="analytics-title" className="scroll-mt-24 space-y-5">
      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="analytics-title" className="text-xl font-extrabold text-navy sm:text-2xl">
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
            <button type="button" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-surface">
              {asTable ? <BarChart3 className="size-4" aria-hidden /> : <Table2 className="size-4" aria-hidden />}
              {asTable ? 'View as charts' : 'View as table'}
            </button>
          )}
          <LoadingButton variant="outline" className="h-11 px-4 text-sm" icon={Download} loading={exporting} loadingText="Preparing…" onClick={onExport}>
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
        <div className={cn('grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12', query.isFetching && 'opacity-80 transition-opacity')}>
          <Kpis kpis={d.kpis} />

          <ChartCard className="md:col-span-2 lg:col-span-8" title="Requests over time" description="Submitted and claimed per day" icon={TrendingUp}>
            <TimeSeries data={d.series} animate={animate} asTable={asTable} />
          </ChartCard>
          <ChartCard className="md:col-span-2 lg:col-span-4" title="Where requests are now" description="Current status of every request" icon={PieIcon}>
            <StatusDonut data={d.status} animate={animate} asTable={asTable} />
          </ChartCard>

          <ChartCard className="md:col-span-2 lg:col-span-4" title="Most requested" description="Documents in this period" icon={FileText}>
            <Documents data={d.by_document} animate={animate} asTable={asTable} />
          </ChartCard>
          <ChartCard className="lg:col-span-4" title="Busiest day" description="Submissions per weekday" icon={CalendarDays}>
            <Weekdays data={d.by_weekday} animate={animate} asTable={asTable} />
          </ChartCard>
          <ChartCard className="lg:col-span-4" title="Turnaround" description="Average days per stage" icon={Timer}>
            <Turnaround data={d.turnaround} />
          </ChartCard>

          <ChartCard className="md:col-span-2 lg:col-span-12" title="Requests by course" description="Which courses send the most requests in this period" icon={GraduationCap} minHeight={false}>
            <Courses data={d.by_program ?? []} animate={animate} asTable={asTable} />
          </ChartCard>

          <ChartCard className="md:col-span-2 lg:col-span-12" title="Graduating vs transferring" description="Requests in this period" icon={Users} minHeight={false}>
            <CategorySplit data={d.by_category} />
          </ChartCard>
        </div>
      )}
      {d && <LiveIndicator updatedAt={query.dataUpdatedAt} fetching={query.isFetching} onRefresh={() => query.refetch()} />}
    </section>
  )
}

/** SectionCard with a minimum height so charts never look squeezed, and a scroll margin under the sticky top bar. */
function ChartCard({ className, minHeight = true, ...props }) {
  return <SectionCard className={cn('scroll-mt-24', minHeight && 'min-h-[22rem]', className)} bodyClassName="p-4 sm:p-6" {...props} />
}

/* ---------- helpers ---------- */

const shortDay = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric' })
function formatDay(iso) {
  return shortDay.format(new Date(`${iso}T00:00:00`))
}
const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0)

function ChartBox({ label, height = 240, children }) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  )
}

/**
 * Hidden for sighted users (screen readers read it); shown when "View as table" is on.
 * IMPORTANT: hide it with a WRAPPER <div className="sr-only">, never sr-only on the <table> itself.
 * A table always grows to fit its longest text, so a "1px" sr-only table was really ~340px wide and
 * stuck out past the right edge — on phones the whole page could then be swiped sideways (white
 * strip) and the bottom nav sat in the wrong place. A plain div really does shrink to 1px.
 */
function DataTable({ caption, columns, rows, visible }) {
  const table = (
    <table className="w-full text-left text-sm">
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
  return visible ? table : <div className="sr-only">{table}</div>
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

function Legend({ color, label, value }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-slate">
      <span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden />
      {label}
      {value != null && <strong className="text-ink tabular-nums">{value}</strong>}
    </span>
  )
}

/* ---------- KPIs ---------- */

function Kpis({ kpis }) {
  const items = [
    { key: 'submitted', label: 'Submitted', icon: FileText, goodWhen: 'up', unit: '' },
    { key: 'claimed', label: 'Claimed', icon: Check, goodWhen: 'up', unit: '' },
    { key: 'avg_turnaround_days', label: 'Avg. days to claim', icon: Clock, goodWhen: 'down', unit: ' days' },
    { key: 'open_now', label: 'Open right now', icon: BarChart3, goodWhen: null, unit: '' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:col-span-2 lg:col-span-12 lg:grid-cols-4">
      {items.map((item) => {
        const k = kpis[item.key]
        return (
          <div key={item.key} className="min-w-0 rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-9 place-items-center rounded-xl bg-ocean-tint text-ocean">
                <item.icon className="size-[18px]" aria-hidden />
              </span>
              <Trend change={k.change} goodWhen={item.goodWhen} />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-navy tabular-nums sm:text-3xl">
              {k.value ?? '—'}
              {k.value != null && item.unit && <span className="text-base font-bold text-slate">{item.unit}</span>}
            </p>
            <p className="text-sm font-medium text-slate">{item.label}</p>
            {item.goodWhen && <p className="mt-0.5 truncate text-xs text-slate">Previous period: {k.previous ?? '—'}</p>}
          </div>
        )
      })}
    </div>
  )
}

/** Arrow + % change. Color says better/worse; the arrow says up/down (never color alone). */
function Trend({ change, goodWhen }) {
  if (change == null || goodWhen == null) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-slate" title="No comparison available">
        <Minus className="size-3.5" aria-hidden />
        <span className="sr-only">No comparison</span>
      </span>
    )
  }
  const up = change > 0
  const flat = change === 0
  const good = flat ? null : (up && goodWhen === 'up') || (!up && goodWhen === 'down')
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn('inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums', good == null ? 'bg-surface text-slate' : good ? 'bg-approved/12 text-green-700' : 'bg-rejected/12 text-red-700')}
      title={good == null ? 'No change' : good ? 'Better than the previous period' : 'Worse than the previous period'}
    >
      <Icon className="size-3.5" aria-hidden />
      {flat ? '0%' : `${up ? '+' : ''}${change}%`}
      <span className="sr-only">{good == null ? '' : good ? ' (better)' : ' (worse)'}</span>
    </span>
  )
}

/* ---------- Requests over time ---------- */

function TimeSeries({ data, animate, asTable }) {
  const total = data.reduce((s, r) => s + r.submitted, 0)
  const claimed = data.reduce((s, r) => s + r.claimed, 0)
  if (total === 0 && claimed === 0) return <EmptyState compact icon={TrendingUp} title="No requests in this period" message="Try a longer date range." />
  const activeDays = data.filter((r) => r.submitted || r.claimed).length
  const sparse = activeDays / data.length < 0.4 || total + claimed < 20 // mostly empty days → bars, not a curve
  const tickEvery = Math.max(1, Math.ceil(data.length / 6)) // about 6 date labels
  const table = <DataTable caption="Requests per day" columns={['Date', 'Submitted', 'Claimed']} rows={data.filter((r) => r.submitted || r.claimed).map((r) => [formatDay(r.date), r.submitted, r.claimed])} visible={asTable} />
  const legend = (
    <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
      <Legend color={C.ocean} label="Submitted" value={total} />
      <Legend color={C.gold} label="Claimed" value={claimed} />
    </div>
  )
  if (asTable) return <div className="max-h-80 overflow-y-auto">{legend}{table}</div>
  const common = { data, margin: { top: 8, right: 8, left: 0, bottom: 0 } }
  const axes = (
    <>
      <CartesianGrid stroke={C.line} vertical={false} />
      <XAxis dataKey="date" tickFormatter={formatDay} tick={axisTick} tickLine={false} axisLine={false} interval={tickEvery - 1} />
      <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={32} />
      <Tooltip content={<ChartTooltip labelFormatter={formatDay} />} cursor={sparse ? { fill: 'var(--color-ocean-tint)' } : { stroke: C.line }} />
    </>
  )
  return (
    <>
      {legend}
      <ChartBox label={`Requests over time: ${total} submitted and ${claimed} claimed in this period.`} height={260}>
        {sparse ? (
          <BarChart {...common} barGap={2}>
            {axes}
            <Bar dataKey="submitted" name="Submitted" fill={C.ocean} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={animate} />
            <Bar dataKey="claimed" name="Claimed" fill={C.gold} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={animate} />
          </BarChart>
        ) : (
          <LineChart {...common}>
            {axes}
            <Line type="linear" dataKey="submitted" name="Submitted" stroke={C.ocean} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} isAnimationActive={animate} />
            <Line type="linear" dataKey="claimed" name="Claimed" stroke={C.goldDark} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} isAnimationActive={animate} />
          </LineChart>
        )}
      </ChartBox>
      {table}
    </>
  )
}

/* ---------- Status donut ---------- */

function StatusDonut({ data, animate, asTable }) {
  const rows = data.filter((s) => s.count > 0)
  const total = rows.reduce((s, r) => s + r.count, 0)
  if (!total) return <EmptyState compact icon={PieIcon} title="No requests yet" message="Statuses appear once students submit." />
  return (
    <>
      {!asTable && (
        <div className="relative mx-auto max-w-[220px]">
          <ChartBox label={`Status of ${total} requests: ${rows.map((r) => `${r.label} ${r.count}`).join(', ')}.`} height={190}>
            <PieChart>
              <Pie data={rows} dataKey="count" nameKey="label" innerRadius="64%" outerRadius="94%" paddingAngle={rows.length > 1 ? 2 : 0} stroke="none" isAnimationActive={animate}>
                {rows.map((r) => (
                  <Cell key={r.status} fill={STATUS_COLOR[r.status]} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ChartBox>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center" aria-hidden>
            <div>
              <p className="text-3xl font-extrabold text-navy tabular-nums">{total}</p>
              <p className="text-xs font-medium text-slate">requests</p>
            </div>
          </div>
        </div>
      )}
      <ul className="mt-4 space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.status} className="flex min-w-0 items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[r.status] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-slate">{r.label}</span>
            <span className="font-semibold text-ink tabular-nums">{r.count}</span>
            <span className="w-10 text-right text-xs text-slate tabular-nums">{pct(r.count, total)}%</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/* ---------- Most requested ---------- */

/** Y-axis label that never wraps or overlaps: shortened with "…", full name in a tooltip. */
function DocTick({ x, y, payload, width }) {
  const full = String(payload.value)
  const maxChars = Math.max(10, Math.floor(width / 7.2))
  const text = full.length > maxChars ? `${full.slice(0, maxChars - 1)}…` : full
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{full}</title>
      <text x={-6} y={0} dy={4} textAnchor="end" fontSize={12} fill="var(--color-ink)">
        {text}
      </text>
    </g>
  )
}

function Documents({ data, animate, asTable }) {
  const isPhone = !useMediaQuery('(min-width: 640px)')
  if (!data.length) return <EmptyState compact icon={FileText} title="No requests in this period" message="Try a longer date range." />
  const table = <DataTable caption="Requests by document" columns={['Document', 'Requests']} rows={data.map((r) => [r.label, r.count])} visible={asTable} />
  if (asTable) return table
  const labelWidth = isPhone ? 120 : 150
  const rows = data.map((r) => ({ ...r, short: r.label.replace(/^Certification of /, 'Cert. of ') }))
  return (
    <>
      <ChartBox label={`Most requested: ${data.map((r) => `${r.label} ${r.count}`).join(', ')}.`} height={rows.length * 40 + 16}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 36, left: 0, bottom: 0 }} barCategoryGap={12}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="short" width={labelWidth} tickLine={false} axisLine={false} tick={(props) => <DocTick {...props} width={labelWidth} />} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-ocean-tint)' }} />
          <Bar dataKey="count" name="Requests" fill={C.ocean} radius={[0, 6, 6, 0]} barSize={22} isAnimationActive={animate}>
            <LabelList dataKey="count" position="right" fontSize={12} fontWeight={700} fill="var(--color-navy)" />
          </Bar>
        </BarChart>
      </ChartBox>
      {table}
    </>
  )
}

/* ---------- Requests by course ---------- */

/**
 * One bar per course (the student's program from the roster), longest first.
 * Each bar is split: navy = Graduating, gold = Transferring (same colors as the category bar),
 * and the total is written at the end of the bar. The server sends the top 8 + "Other".
 */
function Courses({ data, animate, asTable }) {
  const isPhone = !useMediaQuery('(min-width: 640px)')
  if (!data.length) return <EmptyState compact icon={GraduationCap} title="No requests in this period" message="Try a longer date range." />
  const table = (
    <DataTable
      caption="Requests by course"
      columns={['Course', 'Requests', 'Graduating', 'Transferring']}
      rows={data.map((r) => [r.label, r.count, r.graduating, r.transferring])}
      visible={asTable}
    />
  )
  if (asTable) return table
  const top = data[0]
  const labelWidth = isPhone ? 120 : 240
  // "Bachelor of Science in Nursing" → "BS Nursing" so more of the name fits next to the bar
  // gradEnd / transEnd: the total, stored on the piece that ends the bar (the other one is null)
  const rows = data.map((r) => ({
    ...r,
    short: r.label.replace(/^Bachelor of Science in /i, 'BS ').replace(/^Bachelor of Arts in /i, 'AB '),
    gradEnd: r.transferring ? null : r.count,
    transEnd: r.transferring ? r.count : null,
  }))
  return (
    <>
      <p className="mb-3 text-sm text-slate">
        Most requests: <strong className="text-navy">{top.label}</strong> ({top.count})
      </p>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
        <Legend color={C.navy} label="Graduating" />
        <Legend color={C.gold} label="Transferring" />
      </div>
      <ChartBox label={`Requests by course: ${data.map((r) => `${r.label} ${r.count}`).join(', ')}.`} height={rows.length * 40 + 16}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 36, left: 0, bottom: 0 }} barCategoryGap={12}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="short" width={labelWidth} tickLine={false} axisLine={false} tick={(props) => <DocTick {...props} width={labelWidth} />} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-ocean-tint)' }} />
          {/* The TOTAL is written after whichever piece ends the bar: the gold piece, or the navy
              one when nobody from that course is transferring (a 0-width piece gets no label). */}
          <Bar dataKey="graduating" name="Graduating" stackId="course" fill={C.navy} barSize={22} isAnimationActive={animate}>
            <LabelList dataKey="gradEnd" content={TotalLabel} />
          </Bar>
          <Bar dataKey="transferring" name="Transferring" stackId="course" fill={C.gold} barSize={22} isAnimationActive={animate}>
            <LabelList dataKey="transEnd" content={TotalLabel} />
          </Bar>
        </BarChart>
      </ChartBox>
      {table}
    </>
  )
}

/** Number drawn just to the right of a bar piece (x, y, width, height come from recharts). */
function TotalLabel({ x, y, width, height, value }) {
  if (value == null) return null
  return (
    <text x={Number(x) + Number(width) + 6} y={Number(y) + Number(height) / 2} dy={4} fontSize={12} fontWeight={700} fill="var(--color-navy)">
      {value}
    </text>
  )
}

/* ---------- Busiest day ---------- */

function Weekdays({ data, animate, asTable }) {
  const max = Math.max(...data.map((r) => r.count))
  if (!max) return <EmptyState compact icon={CalendarDays} title="No requests in this period" message="Try a longer date range." />
  const peak = data.find((r) => r.count === max)
  const table = <DataTable caption="Submissions per weekday" columns={['Day', 'Requests']} rows={data.map((r) => [r.day, r.count])} visible={asTable} />
  if (asTable) return table
  return (
    <>
      {/* no y-axis (it was clipped on small cards): the value sits on top of each bar instead */}
      <ChartBox label={`Busiest day is ${peak.day} with ${peak.count} submissions.`} height={220}>
        <BarChart data={data} margin={{ top: 22, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid stroke={C.line} vertical={false} />
          <XAxis dataKey="day" tick={axisTick} tickLine={false} axisLine={false} interval={0} />
          <YAxis hide allowDecimals={false} domain={[0, 'dataMax']} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-ocean-tint)' }} />
          <Bar dataKey="count" name="Requests" radius={[6, 6, 0, 0]} maxBarSize={32} isAnimationActive={animate}>
            {data.map((r) => (
              <Cell key={r.day} fill={r.count === max ? C.gold : C.ocean} />
            ))}
            <LabelList dataKey="count" position="top" fontSize={12} fontWeight={700} fill="var(--color-navy)" />
          </Bar>
        </BarChart>
      </ChartBox>
      <p className="mt-3 text-sm text-slate">
        Busiest: <strong className="text-navy">{peak.day}</strong> <span className="text-xs">(gold bar)</span>
      </p>
      {table}
    </>
  )
}

/* ---------- Turnaround ---------- */

function Turnaround({ data }) {
  const usable = data.stages.filter((s) => s.enough && s.days != null)
  const max = Math.max(...usable.map((s) => s.days), 0.1)
  return (
    <div>
      <ol className="relative space-y-5 pl-7 before:absolute before:top-2 before:bottom-2 before:left-[11px] before:w-0.5 before:bg-line">
        {data.stages.map((s, i) => {
          const slow = s.key === data.slowest
          const ok = s.enough && s.days != null
          return (
            <li key={s.key} className="relative">
              <span className={cn('absolute top-0 -left-7 grid size-6 place-items-center rounded-full text-[11px] font-bold', slow ? 'bg-gold text-navy' : 'bg-navy text-white')} aria-hidden>
                {i + 1}
              </span>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{s.label}</span>
                <span className="shrink-0 font-bold text-navy tabular-nums">{ok ? `${s.days} d` : '—'}</span>
              </div>
              {ok ? (
                <>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-accent">
                    <div className={cn('h-full rounded-full', slow ? 'bg-gold' : 'bg-ocean')} style={{ width: `${Math.max(4, (s.days / max) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-slate">
                    Based on {s.samples} request{s.samples === 1 ? '' : 's'}
                    {slow && <strong className="ml-1 text-gold-ink">· Slowest stage</strong>}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-slate">
                  Not enough data yet ({s.samples} of {data.min_samples} needed)
                </p>
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-5 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
        Submit to claim: <strong>{data.overall_days == null ? 'not enough data yet' : `${data.overall_days} days on average`}</strong>. Lower is better.
      </p>
    </div>
  )
}

/* ---------- Category split ---------- */

function CategorySplit({ data }) {
  const total = data.reduce((s, r) => s + r.count, 0)
  if (!total) return <EmptyState compact icon={Users} title="No requests in this period" />
  const [g, t] = data
  const gp = pct(g.count, total)
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full bg-accent" role="img" aria-label={`Graduating ${g.count} (${gp}%), Transferring ${t.count} (${100 - gp}%).`}>
        <div className="h-full bg-navy" style={{ width: `${gp}%` }} />
        <div className="h-full bg-gold" style={{ width: `${100 - gp}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-3">
        <Legend color={C.navy} label="Graduating" value={`${g.count} (${gp}%)`} />
        <Legend color={C.gold} label="Transferring" value={`${t.count} (${100 - gp}%)`} />
      </div>
    </div>
  )
}

function AnalyticsSkeleton() {
  return (
    <div role="status" className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12">
      <span className="sr-only">Loading analytics…</span>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:col-span-2 lg:col-span-12 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-[22rem] rounded-2xl md:col-span-2 lg:col-span-8" />
      <Skeleton className="h-[22rem] rounded-2xl md:col-span-2 lg:col-span-4" />
      <Skeleton className="h-[22rem] rounded-2xl md:col-span-2 lg:col-span-4" />
      <Skeleton className="h-[22rem] rounded-2xl lg:col-span-4" />
      <Skeleton className="h-[22rem] rounded-2xl lg:col-span-4" />
      <Skeleton className="h-72 rounded-2xl md:col-span-2 lg:col-span-12" />
    </div>
  )
}
