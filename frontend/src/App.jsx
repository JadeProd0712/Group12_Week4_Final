import { BrowserRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { AuthProvider } from '@/context/AuthContext'
import AppRouter from '@/routes/AppRouter'
import UpdateNotice from '@/components/common/UpdateNotice'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <UpdateNotice />
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
