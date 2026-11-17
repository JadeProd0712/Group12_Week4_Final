import { Construction } from 'lucide-react'
import { Page, PageHeader } from '@/components/common/Page'
import { EmptyState } from '@/components/common/States'
import { titleFor } from '@/config/nav'
import { useAuth } from '@/hooks/useAuth'
import { useLocation } from 'react-router-dom'

/**
 * TEMPORARY: shown inside the new app shell for pages not built yet.
 * Each one is replaced by its real page in the next steps (see docs/PROJECT_PROGRESS.md).
 */
export default function ComingNext() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const title = titleFor(user.role, pathname) || 'ClearTrack'
  return (
    <Page>
      <PageHeader eyebrow={user.role_label} title={title} description={`Signed in as ${user.full_name}.`} />
      <EmptyState
        icon={Construction}
        title="This page is being built"
        message="The navigation, notifications and account menu already work. This screen comes in the next step."
      />
    </Page>
  )
}
