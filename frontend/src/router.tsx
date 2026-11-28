import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Link, Navigate, useLocation } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { Spinner } from '@/components/ui/ui'
import { useAuth } from '@/hooks/useAuth'
import { ProjectProvider } from '@/hooks/useProject'
import Landing from '@/pages/Landing'
import AuthPage from '@/pages/Auth'

const Overview = lazy(() => import('@/pages/Overview'))
const Monitors = lazy(() => import('@/pages/Monitors'))
const MonitorDetail = lazy(() => import('@/pages/MonitorDetail'))
const Incidents = lazy(() => import('@/pages/Incidents'))
const Logs = lazy(() => import('@/pages/Logs'))
const AlertChannels = lazy(() => import('@/pages/AlertChannels'))
const ApiTester = lazy(() => import('@/pages/ApiTester'))
const ProjectSettings = lazy(() => import('@/pages/ProjectSettings'))

function Protected({ children }: { children: ReactNode }) {
  const { token } = useAuth()
  const location = useLocation()
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <ProjectProvider>{children}</ProjectProvider>
}

const page = (el: ReactNode) => (
  <Suspense
    fallback={
      <div className="grid flex-1 place-items-center py-40">
        <Spinner />
      </div>
    }
  >
    {el}
  </Suspense>
)

function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center p-10 text-center">
      <div>
        <div className="font-mono text-sm text-faint">404</div>
        <h1 className="mt-2 text-xl font-semibold">Page not found</h1>
        <Link to="/" className="mt-4 inline-block text-muted underline underline-offset-[3px] hover:text-fg">
          Go home
        </Link>
      </div>
    </div>
  )
}

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/login', element: <AuthPage mode="login" /> },
  { path: '/signup', element: <AuthPage mode="signup" /> },
  {
    path: '/app',
    element: (
      <Protected>
        <AppShell />
      </Protected>
    ),
    children: [
      { index: true, element: page(<Overview />) },
      { path: 'monitors', element: page(<Monitors />) },
      { path: 'monitors/:id', element: page(<MonitorDetail />) },
      { path: 'incidents', element: page(<Incidents />) },
      { path: 'logs', element: page(<Logs />) },
      { path: 'alerts', element: page(<AlertChannels />) },
      { path: 'tester', element: page(<ApiTester />) },
      { path: 'settings', element: page(<ProjectSettings />) },
    ],
  },
  { path: '*', element: <NotFound /> },
])
