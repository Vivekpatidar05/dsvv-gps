import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/components/AuthProvider'
import { ToastProvider } from '@/components/ToastProvider'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AppLayout } from '@/components/AppLayout'
import { Splash } from '@/components/Splash'
import LoginPage from '@/pages/LoginPage'

/**
 * Pages behind the login are loaded on demand, so each one's heavy library
 * ships only with the page that needs it: Recharts with the dashboard,
 * Mapbox GL with the building form, qrcode.react with the QR Centre. Bundling
 * them together would make every visit to /login download a map engine.
 *
 * LoginPage stays eager — it is the first thing a signed-out visitor sees, and
 * splitting it would only add a round trip.
 */
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const BuildingsPage = lazy(() => import('@/pages/BuildingsPage'))
const BuildingFormPage = lazy(() => import('@/pages/BuildingFormPage'))
const IndoorMapPage = lazy(() => import('@/pages/IndoorMapPage'))
const TouristSpotsPage = lazy(() => import('@/pages/TouristSpotsPage'))
const TouristSpotFormPage = lazy(() => import('@/pages/TouristSpotFormPage'))
const PhotoSpotsPage = lazy(() => import('@/pages/PhotoSpotsPage'))
const PhotoSpotFormPage = lazy(() => import('@/pages/PhotoSpotFormPage'))
const CampusPathsPage = lazy(() => import('@/pages/CampusPathsPage'))
const HelpPointsPage = lazy(() => import('@/pages/HelpPointsPage'))
const HelpPointFormPage = lazy(() => import('@/pages/HelpPointFormPage'))
const QrCodesPage = lazy(() => import('@/pages/QrCodesPage'))
const QrPrintPage = lazy(() => import('@/pages/QrPrintPage'))
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage'))
const WayfindingPage = lazy(() => import('@/pages/WayfindingPage'))
const ContentStudioPage = lazy(() => import('@/pages/ContentStudioPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

/**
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
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              {/* Outside AppLayout on purpose: the print sheet must be paper
                  and nothing else, with no sidebar or header to strip out. */}
              <Route
                path="qr-codes/print"
                element={
                  <Suspense fallback={<Splash label="Preparing print sheet" />}>
                    <QrPrintPage />
                  </Suspense>
                }
              />

              <Route element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="buildings" element={<BuildingsPage />} />
                <Route path="buildings/new" element={<BuildingFormPage />} />
                <Route path="buildings/:id/edit" element={<BuildingFormPage />} />
                <Route path="buildings/:id/indoor" element={<IndoorMapPage />} />
                <Route path="tourist-spots" element={<TouristSpotsPage />} />
                <Route path="tourist-spots/new" element={<TouristSpotFormPage />} />
                <Route path="tourist-spots/:id/edit" element={<TouristSpotFormPage />} />
                <Route path="photo-spots" element={<PhotoSpotsPage />} />
                <Route path="photo-spots/new" element={<PhotoSpotFormPage />} />
                <Route path="photo-spots/:id/edit" element={<PhotoSpotFormPage />} />
                <Route path="campus-paths" element={<CampusPathsPage />} />
                <Route path="help-points" element={<HelpPointsPage />} />
                <Route path="help-points/new" element={<HelpPointFormPage />} />
                <Route path="help-points/:id/edit" element={<HelpPointFormPage />} />
                <Route path="qr-codes" element={<QrCodesPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="wayfinding" element={<WayfindingPage />} />
                <Route path="content" element={<ContentStudioPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
