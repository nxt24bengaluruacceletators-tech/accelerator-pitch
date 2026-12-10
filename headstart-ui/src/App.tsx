import { Navigate, Route, BrowserRouter, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/AuthContext'
import { PackWizardProvider } from './state/PackWizardContext'
import { SignIn } from './pages/SignIn'
import { PitchPacksDashboard } from './pages/PitchPacksDashboard'
import { ApprovedLibrary } from './pages/ApprovedLibrary'
import { ActivityLog } from './pages/ActivityLog'
import { Upload } from './pages/wizard/Upload'
import { Analysing } from './pages/wizard/Analysing'
import { Brief } from './pages/wizard/Brief'
import { PastWork } from './pages/wizard/PastWork'
import { Experts } from './pages/wizard/Experts'
import { Outline } from './pages/wizard/Outline'
import { Review } from './pages/wizard/Review'
import { IndustryInsights } from './pages/wizard/IndustryInsights'
import { Export } from './pages/wizard/Export'
import { ReadyToDownload } from './pages/wizard/ReadyToDownload'
import type { ReactNode } from 'react'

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
  return (
    <AuthProvider>
      {/* basename matches the real browser URL (nginx keeps /app/8511/ in the
          address bar even though it strips it before proxying to this dev
          server) — unrelated to Vite's `base`, which stays '/' since Vite
          itself only ever sees the already-stripped path. */}
      <BrowserRouter basename="/app/8511">
        <Routes>
          <Route path="/" element={<Navigate to="/packs" replace />} />
          <Route path="/sign-in" element={<SignIn />} />
          <Route
            path="/packs"
            element={
              <RequireAuth>
                <PitchPacksDashboard />
              </RequireAuth>
            }
          />
          <Route
            path="/library"
            element={
              <RequireAuth>
                <ApprovedLibrary />
              </RequireAuth>
            }
          />
          <Route
            path="/activity"
            element={
              <RequireAuth>
                <ActivityLog />
              </RequireAuth>
            }
          />
          <Route path="/packs/:packId/upload" element={<WizardRoute><Upload /></WizardRoute>} />
          <Route path="/packs/:packId/analysing" element={<WizardRoute><Analysing /></WizardRoute>} />
          <Route path="/packs/:packId/brief" element={<WizardRoute><Brief /></WizardRoute>} />
          <Route path="/packs/:packId/past-work" element={<WizardRoute><PastWork /></WizardRoute>} />
          <Route path="/packs/:packId/experts" element={<WizardRoute><Experts /></WizardRoute>} />
          <Route path="/packs/:packId/outline" element={<WizardRoute><Outline /></WizardRoute>} />
          <Route path="/packs/:packId/review" element={<WizardRoute><Review /></WizardRoute>} />
          <Route path="/packs/:packId/insights" element={<WizardRoute><IndustryInsights /></WizardRoute>} />
          <Route path="/packs/:packId/export" element={<WizardRoute><Export /></WizardRoute>} />
          <Route path="/packs/:packId/done" element={<WizardRoute><ReadyToDownload /></WizardRoute>} />
          <Route path="*" element={<Navigate to="/packs" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
