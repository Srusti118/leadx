import { Navigate, Route, Routes } from 'react-router-dom'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import { useSession } from '@/lib/authClient'
import { AuthPage } from '@/pages/AuthPage'
import { CampaignsPage } from '@/pages/CampaignsPage'
import { DiscoveryPage } from '@/pages/DiscoveryPage'
import { ExportsPage } from '@/pages/ExportsPage'
import { PipelinesPage } from '@/pages/PipelinesPage'
import { VerifierPage } from '@/pages/VerifierPage'

interface ProtectedRouteProps {
  children: React.JSX.Element
}

const ProtectedRoute = ({ children }: ProtectedRouteProps): React.JSX.Element => {
  const { data: session, isPending } = useSession()

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-xs font-medium text-slate-600">
          Restoring workspace session...
        </div>
      </div>
    )
  }

  if (!session?.user) {
    return <Navigate to="/auth" replace />
  }

  return <WorkspaceLayout>{children}</WorkspaceLayout>
}

export const App = (): React.JSX.Element => (
  <Routes>
    <Route path="/auth" element={<AuthPage />} />
    <Route
      path="/"
      element={
        <ProtectedRoute>
          <DiscoveryPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/pipelines"
      element={
        <ProtectedRoute>
          <PipelinesPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/campaigns"
      element={
        <ProtectedRoute>
          <CampaignsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/exports"
      element={
        <ProtectedRoute>
          <ExportsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/verifier"
      element={
        <ProtectedRoute>
          <VerifierPage />
        </ProtectedRoute>
      }
    />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
)
