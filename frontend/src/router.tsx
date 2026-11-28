import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { createBrowserRouter, isRouteErrorResponse, Link, Navigate, useLocation, useRouteError } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { Spinner } from '@/components/ui/ui'
import { useAuth } from '@/hooks/useAuth'
import { ProjectProvider } from '@/hooks/useProject'
import { captureError } from '@/lib/sentry'
import Landing from '@/pages/Landing'
import AuthPage from '@/pages/Auth'
import { ForgotPassword, ResetPassword } from '@/pages/PasswordReset'

const Overview = lazy(() => import('@/pages/Overview'))
const Monitors = lazy(() => import('@/pages/Monitors'))
const MonitorDetail = lazy(() => import('@/pages/MonitorDetail'))
const Incidents = lazy(() => import('@/pages/Incidents'))
const Logs = lazy(() => import('@/pages/Logs'))
const AlertChannels = lazy(() => import('@/pages/AlertChannels'))
const ApiTester = lazy(() => import('@/pages/ApiTester'))
const ProjectSettings = lazy(() => import('@/pages/ProjectSettings'))
const Account = lazy(() => import('@/pages/Account'))

const FullScreenSpinner = () => (
  <div className="grid min-h-screen place-items-center">
    <Spinner />
  </div>
)

function Protected({ children }: { children: ReactNode }) {
  const { token, restoring } = useAuth()
  const location = useLocation()
  if (restoring) return <FullScreenSpinner />
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <ProjectProvider>{children}</ProjectProvider>
}

/** Login/signup: wait for the refresh-cookie check so signed-in users skip the form. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { restoring } = useAuth()
  return restoring ? <FullScreenSpinner /> : <>{children}</>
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

/** Route error boundary: reports to Sentry and offers a way out instead of a blank page. */
function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  useEffect(() => {
    if (!notFound) captureError(error)
  }, [error, notFound])
  if (notFound) return <NotFound />
  // A new deploy can remove old lazy-loaded chunks; a reload fetches the new ones.
  const chunk = error instanceof Error && /dynamically imported module|Failed to fetch|Loading chunk/i.test(error.message)
  return (
    <div className="grid min-h-screen place-items-center p-10 text-center">
      <div className="max-w-md">
        <div className="font-mono text-sm text-down">{chunk ? 'Update available' : 'Something went wrong'}</div>
        <h1 className="mt-2 text-xl font-semibold">{chunk ? 'A new version was deployed' : 'This page crashed'}</h1>
        <p className="mt-2 text-muted">
          {chunk ? 'Reload to get the latest version.' : 'The error has been reported. Try reloading, or head back to the dashboard.'}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button onClick={() => window.location.reload()} className="h-8 cursor-pointer rounded-md bg-fg px-3 font-medium text-canvas">
            Reload
          </button>
          <Link to="/app" className="inline-flex h-8 items-center rounded-md border border-line-strong bg-surface-2 px-3 font-medium">
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/login', element: <GuestOnly><AuthPage mode="login" /></GuestOnly> },
      { path: '/signup', element: <GuestOnly><AuthPage mode="signup" /></GuestOnly> },
      { path: '/forgot-password', element: <ForgotPassword /> },
      { path: '/reset-password', element: <ResetPassword /> },
      {
        path: '/app',
        element: (
          <Protected>
            <AppShell />
          </Protected>
        ),
        children: [
          { errorElement: <RouteError />, children: [
            { index: true, element: page(<Overview />) },
            { path: 'monitors', element: page(<Monitors />) },
            { path: 'monitors/:id', element: page(<MonitorDetail />) },
            { path: 'incidents', element: page(<Incidents />) },
            { path: 'logs', element: page(<Logs />) },
            { path: 'alerts', element: page(<AlertChannels />) },
            { path: 'tester', element: page(<ApiTester />) },
            { path: 'settings', element: page(<ProjectSettings />) },
            { path: 'account', element: page(<Account />) },
          ] },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])
