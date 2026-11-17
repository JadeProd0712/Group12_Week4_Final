import { useEffect, useId, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react'
import { useDebounce } from '@/hooks/useData'
import { badgeCount } from '@/lib/format'
import { cn } from '@/lib/utils'

/*
 * Toolbar pieces (one pattern everywhere):
 *   <Toolbar>
 *     <SearchBar/> <FilterButton/> <SortSelect/>
 *   </Toolbar>
 *   <FilterChips/>     quick filters (scroll sideways on phones)
 *   <ActiveFilters/>   removable chips + "Clear all"
 */

export function Toolbar({ children, className }) {
  return <div className={cn('flex items-center gap-2', className)}>{children}</div>
}

/** Rounded search field with magnifier + clear button. Calls onChange 300ms after typing stops. */
export function SearchBar({ value, onChange, placeholder = 'Search', className, autoFocus }) {
  const [text, setText] = useState(value ?? '')
  const debounced = useDebounce(text, 300)
  const lastSent = useRef(value ?? '') // what WE last sent up

  // Take a new value from outside ONLY if it isn't the echo of our own typing.
  // (Bug fix: the echo used to overwrite letters typed while the URL was updating.)
  useEffect(() => {
    const incoming = value ?? ''
    if (incoming !== lastSent.current) {
      lastSent.current = incoming
      setText(incoming) // e.g. "Clear all" or the Back button
    }
  }, [value])
  useEffect(() => {
    if (debounced !== lastSent.current) {
      lastSent.current = debounced
      onChange(debounced)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  return (
    <label className={cn('relative block min-w-0 flex-1', className)}>
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate" aria-hidden />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        enterKeyHint="search"
        className="h-12 w-full rounded-full border border-line bg-white pr-12 pl-12 text-base text-ink shadow-soft placeholder:text-slate/80 focus:border-ocean focus:ring-4 focus:ring-ocean/15 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          onClick={() => {
            setText('')
            lastSent.current = ''
            onChange('')
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-full text-slate hover:bg-accent hover:text-navy"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </label>
  )
}

/** Filter icon button with a count badge (opens a FilterSheet). */
export function FilterButton({ count = 0, onClick, label = 'Filters' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative inline-flex h-12 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-4 font-semibold text-navy shadow-soft transition-colors hover:bg-surface active:scale-[0.97]"
      aria-label={count ? `${label} (${count} active)` : label}
    >
      <SlidersHorizontal className="size-5" aria-hidden />
      <span className="hidden sm:inline">{label}</span>
      {count > 0 && (
        <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-ocean px-1 text-[11px] font-bold text-white">
          {badgeCount(count)}
        </span>
      )}
    </button>
  )
}

/** Small native select used for sorting (native = best on phones). */
export function SortSelect({ value, onChange, options, label = 'Sort' }) {
  const id = useId()
  return (
    <div className="hidden shrink-0 items-center gap-2 sm:flex">
      <label htmlFor={id} className="text-sm font-medium text-slate">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 rounded-full border border-line bg-white pr-9 pl-4 text-sm font-semibold text-navy shadow-soft focus:border-ocean focus:ring-4 focus:ring-ocean/15 focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * Quick filter chips: [All] [Submitted 3] [Under Review] … One selected at a time.
 * Scrolls sideways inside its own row on phones (the PAGE never scrolls sideways).
 */
export function FilterChips({ options, value, onChange, label = 'Quick filters', layoutId = 'chip' }) {
  return (
    <div role="radiogroup" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors duration-150',
              active ? 'border-navy text-white' : 'border-line bg-white text-navy hover:bg-surface',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-navy"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && (
              <span
                className={cn(
                  'relative rounded-full px-1.5 text-xs tabular-nums',
                  active ? 'bg-white/20 text-white' : 'bg-surface text-slate',
                )}
              >
                {badgeCount(o.count) || '0'}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Removable chips for active advanced filters, with Clear all. */
export function ActiveFilters({ items, onClear }) {
  if (!items.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={item.onRemove}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ocean-tint pr-2 pl-3 text-sm font-semibold text-ocean hover:bg-accent"
          aria-label={`Remove filter: ${item.label}`}
        >
          {item.label}
          <X className="size-4" aria-hidden />
        </button>
      ))}
      <button type="button" onClick={onClear} className="h-9 px-2 text-sm font-semibold text-slate hover:text-navy hover:underline">
        Clear all
      </button>
    </div>
  )
}

/** Segmented control: a track with 2–4 segments (switch views or pick one option). */
export function SegmentedControl({ options, value, onChange, label, layoutId = 'segment', className }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex rounded-full bg-surface p-1 ring-1 ring-line', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors',
              active ? 'text-navy' : 'text-slate hover:text-navy',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-white shadow-soft"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            {o.icon && <o.icon className="relative size-4" aria-hidden />}
            <span className="relative truncate">{o.label}</span>
            {o.count !== undefined && <span className="relative text-xs tabular-nums">({o.count})</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Tile: a big selectable option (radio or checkbox styled as a card with icon).
 *   <Tile type="radio" name="type" checked onChange icon={FileText} title description />
 */
export function Tile({ type = 'radio', checked, onChange, icon: Icon, title, description, meta, disabled, name, value }) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={cn(
        'relative flex cursor-pointer items-start gap-3 rounded-2xl border bg-white p-4 transition-[border-color,box-shadow,transform] duration-200 active:scale-[0.99]',
        checked ? 'border-ocean shadow-soft ring-2 ring-ocean/15' : 'border-line hover:border-ocean/40',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <input id={id} type={type} name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} className="peer sr-only" />
      {Icon && (
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl transition-colors', checked ? 'bg-ocean text-white' : 'bg-ocean-tint text-ocean')}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-navy">{title}</span>
        {description && <span className="mt-0.5 block text-sm text-slate">{description}</span>}
        {meta && <span className="mt-2 block">{meta}</span>}
      </span>
      <span
        aria-hidden
        className={cn(
          'grid size-6 shrink-0 place-items-center border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ocean peer-focus-visible:ring-offset-2',
          type === 'radio' ? 'rounded-full' : 'rounded-md',
          checked ? 'border-ocean bg-ocean text-white' : 'border-input bg-white',
        )}
      >
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </label>
  )
}

/** Compact pagination: ‹ Prev · Page 2 of 5 · Next ›  (+ results count). */
export function Pagination({ page, count, pageSize = 10, onChange, noun = 'results' }) {
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const from = count ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, count)
  return (
    <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 pt-1 sm:flex-row">
      <p className="text-sm text-slate">
        {count ? (
          <>
            Showing <span className="font-semibold text-ink">{from}–{to}</span> of <span className="font-semibold text-ink">{count}</span> {noun}
          </>
        ) : (
          `0 ${noun}`
        )}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <PageButton disabled={page <= 1} onClick={() => onChange(page - 1)} label="Previous page">
            <ChevronLeft className="size-5" aria-hidden />
          </PageButton>
          <span className="px-3 text-sm font-semibold text-navy tabular-nums">
            Page {page} of {pages}
          </span>
          <PageButton disabled={page >= pages} onClick={() => onChange(page + 1)} label="Next page">
            <ChevronRight className="size-5" aria-hidden />
          </PageButton>
        </div>
      )}
    </nav>
  )
}

function PageButton({ children, disabled, onClick, label }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="grid size-11 place-items-center rounded-full border border-line bg-white text-navy shadow-soft transition hover:bg-surface active:scale-95 disabled:opacity-40"
    >
      {children}
    </button>
  )
}

/** On/off switch (settings). */
export function Switch({ checked, onChange, label, description, disabled }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block font-semibold text-ink">{label}</span>
        {description && <span className="block text-sm text-slate">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50',
          checked ? 'bg-ocean' : 'bg-input',
        )}
      >
        <motion.span
          className="absolute top-1 left-1 size-5 rounded-full bg-white shadow"
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 35 }}
        />
      </button>
    </div>
  )
}
