import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/AuthContext'
import { AnalysisProvider } from './state/AnalysisContext'
import { PackWizardProvider } from './state/PackWizardContext'

const SignIn = lazy(() => import('./pages/SignIn'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Library = lazy(() => import('./pages/Library'))
const ActivityLog = lazy(() => import('./pages/ActivityLog'))
const Help = lazy(() => import('./pages/Help'))
const Explore = lazy(() => import('./pages/Explore'))

const Upload = lazy(() => import('./pages/wizard/Upload'))
const Analysing = lazy(() => import('./pages/wizard/Analysing'))
const Brief = lazy(() => import('./pages/wizard/Brief'))
const PastWork = lazy(() => import('./pages/wizard/PastWork'))
const Experts = lazy(() => import('./pages/wizard/Experts'))
const Outline = lazy(() => import('./pages/wizard/Outline'))
const Review = lazy(() => import('./pages/wizard/Review'))
const Export = lazy(() => import('./pages/wizard/Export'))
const Done = lazy(() => import('./pages/wizard/Done'))

// Each page is its own lazy-loaded chunk (kept — see build output, every
// route still ships as a separate file for a fast first paint), but
// Suspense is a single boundary around the whole <Routes>. The FIRST time
// you visit a given route, React has to suspend while that chunk's network
// request completes, which blanks out everything inside the boundary
// (the sidebar included, since AppLayout lives inside each page chunk) and
// shows the "Loading…" fallback — on a real network this reads exactly
// like a full document reload/refresh even though it's a pure SPA
// transition. Fire off the same dynamic import()s for every route right
// after first paint (low priority, well after the initial chunk is done)
// so the module cache is warm by the time the user actually clicks through
// the wizard — lazy() then resolves from cache with no visible fallback.
const PREFETCHABLE_CHUNKS = [
  () => import('./pages/SignIn'),
  () => import('./pages/Dashboard'),
  () => import('./pages/Library'),
  () => import('./pages/ActivityLog'),
  () => import('./pages/Help'),
  () => import('./pages/Explore'),
  () => import('./pages/wizard/Upload'),
  () => import('./pages/wizard/Analysing'),
  () => import('./pages/wizard/Brief'),
  () => import('./pages/wizard/PastWork'),
  () => import('./pages/wizard/Experts'),
  () => import('./pages/wizard/Outline'),
  () => import('./pages/wizard/Review'),
  () => import('./pages/wizard/Export'),
  () => import('./pages/wizard/Done'),
]

function useRoutePrefetch() {
  useEffect(() => {
    const idle = (cb: () => void) =>
      'requestIdleCallback' in window ? requestIdleCallback(cb) : setTimeout(cb, 300)
    idle(() => {
      for (const load of PREFETCHABLE_CHUNKS) void load()
    })
  }, [])
}

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-gray-400">
      Loading…
    </div>
  )
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  if (!session) return <Navigate to="/sign-in" replace />
  return <>{children}</>
}

function WizardRoute({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <PackWizardProvider>{children}</PackWizardProvider>
    </RequireAuth>
  )
}

export default function App() {
  useRoutePrefetch()
  return (
    <AuthProvider>
      {/* AnalysisProvider is mounted once here, above the router, so an
          in-flight RFP analysis (its fetch/SSE stream) keeps running when
          the user navigates to another route — it used to live inside the
          per-route Analysing component, which aborted the request as soon
          as you left that page. */}
      <AnalysisProvider>
        {/* In local dev, nginx keeps /app/8512/ in the address bar while
            stripping it before proxying to this dev server, so BrowserRouter
            needs that prefix to compute matches. The CloudFront-hosted build
            is served from the domain root, so it uses no basename. */}
        <BrowserRouter basename={import.meta.env.DEV ? '/app/8512' : '/'}>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Navigate to="/packs" replace />} />
              <Route path="/sign-in" element={<SignIn />} />
              <Route path="/packs" element={<RequireAuth><Dashboard /></RequireAuth>} />
              <Route path="/library" element={<RequireAuth><Library /></RequireAuth>} />
              <Route path="/activity" element={<RequireAuth><ActivityLog /></RequireAuth>} />
              <Route path="/help" element={<RequireAuth><Help /></RequireAuth>} />
              <Route path="/explore" element={<RequireAuth><Explore /></RequireAuth>} />

              <Route path="/packs/:packId/upload" element={<WizardRoute><Upload /></WizardRoute>} />
              <Route path="/packs/:packId/analysing" element={<WizardRoute><Analysing /></WizardRoute>} />
              <Route path="/packs/:packId/brief" element={<WizardRoute><Brief /></WizardRoute>} />
              <Route path="/packs/:packId/past-work" element={<WizardRoute><PastWork /></WizardRoute>} />
              <Route path="/packs/:packId/experts" element={<WizardRoute><Experts /></WizardRoute>} />
              <Route path="/packs/:packId/outline" element={<WizardRoute><Outline /></WizardRoute>} />
              <Route path="/packs/:packId/review" element={<WizardRoute><Review /></WizardRoute>} />
              <Route path="/packs/:packId/export" element={<WizardRoute><Export /></WizardRoute>} />
              <Route path="/packs/:packId/done" element={<WizardRoute><Done /></WizardRoute>} />

              <Route path="*" element={<Navigate to="/packs" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AnalysisProvider>
    </AuthProvider>
  )
}
