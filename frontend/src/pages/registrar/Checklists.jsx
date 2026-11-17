import { FileText, GraduationCap, Info, ListChecks } from 'lucide-react'
import { SegmentedControl } from '@/components/common/Controls'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import Skeleton from '@/components/common/Skeleton'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Checklist } from '@/components/requests/RequestParts'
import { CATEGORIES } from '@/config/status'
import { useOptions } from '@/hooks/useData'
import { useUrlState } from '@/hooks/useUrlState'

/**
 * View-only list of the requirements per request type and category.
 * They come from the school's paper forms (Request Slip, Application for Graduation).
 * Changing them is a database task for now (Django /admin/ → Checklist templates).
 */
export default function Checklists() {
  const options = useOptions()
  const [state, setState] = useUrlState({ category: 'GRADUATING' })
  const templates = (options.data?.templates ?? []).filter((t) => t.category === state.category)

  return (
    <Page width="form">
      <PageHeader eyebrow="System" title="Checklists" description="What each request needs before you can approve it." />

      <SegmentedControl
        label="Category"
        layoutId="checklist-category"
        className="max-w-sm"
        value={state.category}
        onChange={(category) => setState({ category })}
        options={Object.entries(CATEGORIES).map(([value, label]) => ({ value, label }))}
      />

      {options.isPending ? (
        <div className="space-y-5">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      ) : options.isError ? (
        <ErrorState title="Couldn’t load the checklists" onRetry={() => options.refetch()} />
      ) : templates.length === 0 ? (
        <EmptyState icon={ListChecks} title="No checklist for this category" message="Add one in the Django admin under Checklist templates." />
      ) : (
        templates.map((t) => (
          <SectionCard
            key={t.id}
            title={t.request_type_label}
            description={`${t.items.length} items · ${t.items.filter((i) => i.required).length} required`}
            icon={t.request_type === 'GRADUATION_APPLICATION' ? GraduationCap : FileText}
          >
            {t.description && <p className="mb-2 text-sm text-slate">{t.description}</p>}
            <Checklist items={t.items.map((i) => ({ ...i, is_complete: false }))} preview />
          </SectionCard>
        ))
      )}

      <p className="flex gap-2 rounded-2xl bg-ocean-tint p-4 text-sm text-navy">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        Items marked “To be confirmed” are placeholders until the Registrar’s Office confirms the exact requirement (for example, the OSAS clearance form).
      </p>
    </Page>
  )
}
