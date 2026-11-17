import { BrowserRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { AuthProvider } from '@/context/AuthContext'
import AppRouter from '@/routes/AppRouter'
import UpdateNotice from '@/components/common/UpdateNotice'
import WakeNotice from '@/components/common/WakeNotice'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <UpdateNotice />
        <WakeNotice />
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
