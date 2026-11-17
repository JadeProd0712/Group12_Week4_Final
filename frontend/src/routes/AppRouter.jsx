import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell from '@/components/shell/AppShell'
import Login from '@/pages/public/Login'
import Welcome from '@/pages/public/Welcome'
import FullPageLoader from '@/components/common/FullPageLoader'
import NotFound from '@/pages/public/NotFound'
import ProtectedRoute from './ProtectedRoute'

// Pages load only when opened (lighter on mobile data)
const RequestLink = lazy(() => import('@/pages/public/RequestLink'))
const SetPassword = lazy(() => import('@/pages/public/SetPassword'))
const ConfirmEmail = lazy(() => import('@/pages/public/ConfirmEmail'))
const ChangeRequiredPassword = lazy(() => import('@/pages/public/ChangeRequiredPassword'))
const StudentHome = lazy(() => import('@/pages/student/Home'))
const MyRequests = lazy(() => import('@/pages/student/MyRequests'))
const RequestDetail = lazy(() => import('@/pages/student/RequestDetail'))
const NewRequest = lazy(() => import('@/pages/student/NewRequest'))
const Claims = lazy(() => import('@/pages/student/Claims'))
const Help = lazy(() => import('@/pages/student/Help'))
const Profile = lazy(() => import('@/pages/shared/Profile'))
const Settings = lazy(() => import('@/pages/shared/Settings'))
const Notifications = lazy(() => import('@/pages/shared/Notifications'))
const RegistrarDashboard = lazy(() => import('@/pages/registrar/Dashboard'))
const RequestList = lazy(() => import('@/pages/registrar/RequestList'))
const RequestReview = lazy(() => import('@/pages/registrar/RequestReview'))
const ActivityLog = lazy(() => import('@/pages/registrar/ActivityLog'))
const DocumentTypes = lazy(() => import('@/pages/registrar/DocumentTypes'))
const DocumentTypeEditor = lazy(() => import('@/pages/registrar/DocumentTypeEditor'))
const Students = lazy(() => import('@/pages/registrar/Students'))
const StudentRecord = lazy(() => import('@/pages/registrar/StudentRecord'))
const ImportStudents = lazy(() => import('@/pages/registrar/ImportStudents'))
const ImportHistory = lazy(() => import('@/pages/registrar/ImportHistory'))
const ImportDetail = lazy(() => import('@/pages/registrar/ImportHistory').then((m) => ({ default: m.ImportDetail })))


export default function AppRouter() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading…" />}>
    <Routes>
      {/* Launch screen → Welcome (logged-in users go straight to their area) */}
      <Route path="/" element={<Welcome />} />
      <Route path="/login" element={<Login />} />
      <Route path="/activate" element={<RequestLink key="activate" mode="activate" />} />
      <Route path="/forgot-password" element={<RequestLink key="reset" mode="reset" />} />
      <Route path="/set-password" element={<SetPassword />} />
      <Route path="/confirm-email" element={<ConfirmEmail />} />
      <Route path="/change-password" element={<ChangeRequiredPassword />} />

      <Route element={<ProtectedRoute role="STUDENT" />}>
        <Route path="/student" element={<AppShell />}>
          <Route index element={<StudentHome />} />
          <Route path="requests" element={<MyRequests />} />
          <Route path="requests/:id" element={<RequestDetail />} />
          <Route path="new" element={<NewRequest />} />
          <Route path="claims" element={<Claims />} />
          <Route path="help" element={<Help />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="*" element={<NotFound inShell />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="REGISTRAR" />}>
        <Route path="/registrar" element={<AppShell />}>
          <Route index element={<RegistrarDashboard />} />
          {/* key = remount when switching queue ↔ history, so filters don't leak between them */}
          <Route path="requests" element={<RequestList key="active" scope="active" />} />
          <Route path="requests/:id" element={<RequestReview />} />
          <Route path="history" element={<RequestList key="history" scope="history" />} />
          <Route path="activity" element={<ActivityLog />} />
          <Route path="document-types" element={<DocumentTypes />} />
          <Route path="document-types/:id" element={<DocumentTypeEditor />} />
          {/* old link: checklists now live inside each document type */}
          <Route path="checklists" element={<Navigate to="/registrar/document-types" replace />} />
          <Route path="students" element={<Students />} />
          <Route path="students/import" element={<ImportStudents />} />
          <Route path="students/:id" element={<StudentRecord />} />
          <Route path="imports" element={<ImportHistory />} />
          <Route path="imports/:id" element={<ImportDetail />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="*" element={<NotFound inShell />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  )
}
