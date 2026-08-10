import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/components/AuthProvider'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AppLayout } from '@/components/AppLayout'
import LoginPage from '@/pages/LoginPage'
import DashboardPage from '@/pages/DashboardPage'
import NotFoundPage from '@/pages/NotFoundPage'

/**
 * Routing.
 *
 * /login is the only public route. Everything else is nested inside
 * <ProtectedRoute>, so protection is structural: a page added in the wrong
 * place would be obvious here, and there is no per-page check to forget.
 *
 * The catch-all sits inside the protected branch too, so an unknown URL asks a
 * signed-out visitor to log in rather than confirming which pages exist.
 */
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
