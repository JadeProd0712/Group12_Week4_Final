import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Camera, CircleHelp, IdCard, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { Avatar } from '@/components/common/Brand'
import AvatarEditor from '@/components/profile/AvatarEditor'
import { Page, PageHeader, SectionCard } from '@/components/common/Page'
import { DetailList } from '@/components/requests/RequestParts'
import { site } from '@/config/site'
import { useAuth } from '@/hooks/useAuth'
import { formatDateTime } from '@/lib/format'
import { fadeUp } from '@/lib/motion'
import { btn, card } from '@/lib/styles'
import { cn } from '@/lib/utils'

/** My profile (both roles). Details come from the school roster, so students can't edit them here. */
export default function Profile() {
  const { user } = useAuth()
  const isStudent = user.role === 'STUDENT'
  const base = isStudent ? '/student' : '/registrar'
  const [editing, setEditing] = useState(false)

  return (
    <Page width="form">
      <PageHeader eyebrow="Account" title="My" highlight="profile" />

      <motion.section variants={fadeUp} initial="hidden" animate="show" className={cn(card, 'flex flex-col items-center p-6 text-center sm:flex-row sm:text-left')}>
        {/* Tap the photo (or the camera badge) to change it */}
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="group relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-4 focus-visible:outline-none"
          aria-label={user.avatar_url ? 'Change profile photo' : 'Add a profile photo'}
        >
          <Avatar name={user.full_name} src={user.avatar_url} className="size-24 text-3xl transition-transform duration-200 group-hover:scale-[1.03] group-active:scale-95" />
          <span className="absolute -right-0.5 -bottom-0.5 grid size-9 place-items-center rounded-full bg-gold text-navy shadow-soft ring-4 ring-white">
            <Camera className="size-4" aria-hidden />
          </span>
        </button>
        <div className="mt-4 sm:mt-0 sm:ml-6">
          <h2 className="text-xl font-extrabold text-navy">{user.full_name}</h2>
          <p className="text-slate">{isStudent ? user.student_id : user.email}</p>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-ocean-tint px-3 py-1 text-sm font-semibold text-ocean">
            <ShieldCheck className="size-4" aria-hidden />
            {user.role_label}
          </span>
        </div>
      </motion.section>
      <AvatarEditor open={editing} onClose={() => setEditing(false)} />

      <SectionCard title={isStudent ? 'School record' : 'Account details'} icon={IdCard}>
        <DetailList
          rows={[
            { label: 'Full name', value: user.full_name },
            { label: 'Student ID', value: user.student_id },
            { label: 'Email', value: user.email },
            { label: 'Program', value: user.program },
            { label: 'Role', value: user.role_label },
            { label: 'Last login', value: user.last_login ? formatDateTime(user.last_login) : null },
          ]}
        />
        {isStudent && (
          <p className="mt-5 flex gap-2 rounded-xl bg-ocean-tint p-3 text-sm text-navy">
            <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
            Something wrong? Your details come from the school roster. Ask the {site.office} to correct them.
          </p>
        )}
      </SectionCard>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to={`${base}/settings`} className={btn.outline}>
          <KeyRound className="size-4" aria-hidden /> Change password
        </Link>
        {isStudent && (
          <Link to="/student/help" className={btn.ghost}>
            <CircleHelp className="size-4" aria-hidden /> Help & contacts
          </Link>
        )}
      </div>
    </Page>
  )
}
