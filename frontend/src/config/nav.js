import {
  Activity,
  Bell,
  CircleHelp,
  ClipboardList,
  FilePlus2,
  FileText,
  FolderClock,
  History,
  House,
  LayoutDashboard,
  FileStack,
  PackageCheck,
  ScanSearch,
  Settings,
  Upload,
  User,
  Users,
} from 'lucide-react'

/**
 * Navigation is defined ONCE here and drawn three ways:
 *   phones  → floating bottom bar (`tabs`, with a raised center `action`) + "More" sheet (`more`)
 *   tablets → slim icon rail (tabs + action)
 *   desktop → full navy sidebar (`sections`)
 *
 * `badge` names a key the shell fills with a live count.
 */
export const NAV = {
  STUDENT: {
    home: '/student',
    tabs: [
      { to: '/student', label: 'Home', icon: House, end: true },
      { to: '/student/requests', label: 'Requests', icon: FileText },
      { to: '/student/claims', label: 'Claims', icon: PackageCheck, badge: 'ready' },
    ],
    // Center raised gold button — the student's main job: request something.
    action: { to: '/student/new', label: 'New request', icon: FilePlus2 },
    more: [
      { to: '/student/notifications', label: 'Notifications', icon: Bell, description: 'All updates about your requests' },
      { to: '/student/profile', label: 'My profile', icon: User, description: 'Your student details' },
      { to: '/student/help', label: 'Help & FAQ', icon: CircleHelp, description: 'How clearance works, contacts' },
      { to: '/student/settings', label: 'Settings', icon: Settings, description: 'Password and notifications' },
    ],
    sections: [
      {
        title: 'Clearance',
        items: [
          { to: '/student', label: 'Home', icon: House, end: true },
          { to: '/student/requests', label: 'My requests', icon: FileText },
          { to: '/student/claims', label: 'Claims', icon: PackageCheck, badge: 'ready' },
        ],
      },
      {
        title: 'Account',
        items: [
          { to: '/student/notifications', label: 'Notifications', icon: Bell },
          { to: '/student/profile', label: 'My profile', icon: User },
          { to: '/student/help', label: 'Help & FAQ', icon: CircleHelp },
          { to: '/student/settings', label: 'Settings', icon: Settings },
        ],
      },
    ],
  },

  REGISTRAR: {
    home: '/registrar',
    tabs: [
      { to: '/registrar', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/registrar/requests', label: 'Requests', icon: ClipboardList, badge: 'queue' },
      { to: '/registrar/history', label: 'History', icon: History },
    ],
    // Center raised gold button — the registrar's main job at the counter: find a student fast.
    action: { search: true, label: 'Find student', icon: ScanSearch },
    more: [
      { to: '/registrar/students', label: 'Students', icon: Users, description: 'Roster of graduating & transferring students' },
      { to: '/registrar/students/import', label: 'Import students', icon: Upload, description: 'Bulk upload from a CSV file' },
      { to: '/registrar/imports', label: 'Import history', icon: FolderClock, description: 'Past uploads and rejected rows' },
      { to: '/registrar/notifications', label: 'Notifications', icon: Bell, description: 'Submissions and student actions' },
      { to: '/registrar/activity', label: 'Activity log', icon: Activity, description: 'Who did what, and when' },
      { to: '/registrar/document-types', label: 'Document types', icon: FileStack, description: 'Documents, their forms and checklists' },
      { to: '/registrar/profile', label: 'My profile', icon: User, description: 'Your account details' },
      { to: '/registrar/settings', label: 'Settings', icon: Settings, description: 'Password and notifications' },
    ],
    sections: [
      {
        title: 'Requests',
        items: [
          { to: '/registrar', label: 'Dashboard', icon: LayoutDashboard, end: true },
          { to: '/registrar/requests', label: 'Request queue', icon: ClipboardList, badge: 'queue' },
          { to: '/registrar/history', label: 'History', icon: History },
        ],
      },
      {
        title: 'Students',
        items: [
          { to: '/registrar/students', label: 'Students', icon: Users, end: true },
          { to: '/registrar/students/import', label: 'Import students', icon: Upload },
          { to: '/registrar/imports', label: 'Import history', icon: FolderClock },
        ],
      },
      {
        title: 'System',
        items: [
          { to: '/registrar/notifications', label: 'Notifications', icon: Bell },
          { to: '/registrar/activity', label: 'Activity log', icon: Activity },
          { to: '/registrar/document-types', label: 'Document types', icon: FileStack },
          { to: '/registrar/settings', label: 'Settings', icon: Settings },
        ],
      },
    ],
  },
}

/** Title for the top bar: the nav item whose path best matches the current URL. */
export function titleFor(role, pathname) {
  const nav = NAV[role]
  if (!nav) return ''
  const all = [...nav.sections.flatMap((s) => s.items), ...nav.more, nav.action.to ? nav.action : null].filter(Boolean)
  const match = all
    .filter((i) => (i.to === nav.home ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0]
  return match?.label ?? ''
}
